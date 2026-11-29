import Fastify from "fastify";
import { config } from "./config.js";
import { allPlayers, loadAccounts } from "./accounts.js";
import { applySchema } from "./db/schema.js";
import { registerAuth, getUsernameFromRequest } from "./auth/auth.js";
import { createNewGame, listGames, loadGame, markReminded, deleteGame, getMoveStats } from "./game/store.js";
import { MAX_PLAYERS } from "./game/gameEngine.js";
import { saveSubscription, notifyUser, type PushSubscriptionRow } from "./push.js";
import { setupSocket } from "./socket/index.js";
import { gameCreationLimiter, pushSubscriptionLimiter, requestLimiter, TOO_MANY_REQUESTS } from "./rateLimit.js";

const app = Fastify({
  logger: true,
  // No request of this API comes close to it (the default is 1 MiB).
  bodyLimit: 16 * 1024,
  // In production nginx is the only client: the address to count requests
  // against is the one it appends to X-Forwarded-For, not its own. Only that
  // last hop is trusted, so a client cannot pick its address with the header.
  trustProxy: (_address, hop) => hop === 0,
});

app.addHook("onRequest", async (req, reply) => {
  if (req.url === "/api/health") return;
  if (!requestLimiter.hit(req.ip)) return reply.code(429).send({ error: TOO_MANY_REQUESTS });
});

// Before anything reads the database (loadAccounts below).
await applySchema();
await loadAccounts();
await registerAuth(app);

// Silent: Docker's HEALTHCHECK calls this every 30 seconds and would drown the real logs.
app.get("/api/health", { logLevel: "silent" }, async () => ({ ok: true }));

app.get("/api/games", async (req, reply) => {
  const username = getUsernameFromRequest(req);
  if (!username) return reply.code(401).send({ error: "Non authentifié" });
  return { games: await listGames(username) };
});

app.get("/api/stats", async (req, reply) => {
  const username = getUsernameFromRequest(req);
  if (!username) return reply.code(401).send({ error: "Non authentifié" });
  return getMoveStats(username);
});

app.post<{ Body: { opponents?: string[] } | undefined }>("/api/games", async (req, reply) => {
  const username = getUsernameFromRequest(req);
  if (!username) return reply.code(401).send({ error: "Non authentifié" });

  if (!gameCreationLimiter.hit(username)) return reply.code(429).send({ error: TOO_MANY_REQUESTS });

  // Without an explicit choice (clients from before 3-player games), keep the
  // original pairing: player1 against player2.
  const opponents = req.body?.opponents ?? [config.players.player1.username, config.players.player2.username];
  const participants = new Set([username, ...opponents]);
  const knownPlayers = allPlayers();
  const validOpponents = opponents.every((o) => knownPlayers.some((p) => p.username === o));
  if (!validOpponents || participants.size < 2 || participants.size > MAX_PLAYERS) {
    return reply.code(400).send({ error: "Choix des joueurs invalide" });
  }

  // The creator plays first; the others follow in the accounts' configured order.
  const ordered = knownPlayers.map((p) => p.username).filter((u) => participants.has(u));
  const creatorIndex = Math.max(ordered.indexOf(username), 0);
  const usernames = [...ordered.slice(creatorIndex), ...ordered.slice(0, creatorIndex)];
  const game = await createNewGame(usernames);

  for (const player of game.players) {
    if (player.username === username) continue;
    await notifyUser(player.username, {
      title: "Scrabble",
      body: `${username} a lancé une nouvelle partie !`,
    });
  }

  return { gameId: game.id };
});

app.post<{ Params: { id: string } }>("/api/games/:id/remind", async (req, reply) => {
  const username = getUsernameFromRequest(req);
  if (!username) return reply.code(401).send({ error: "Non authentifié" });

  const game = await loadGame(req.params.id);
  if (!game.players.some((p) => p.username === username)) {
    return reply.code(403).send({ error: "Accès refusé" });
  }
  if (game.status === "finished" || game.currentPlayerId === username) {
    return reply.code(400).send({ error: "Impossible de relancer maintenant" });
  }
  const lastActivity =
    game.lastRemindedAt && new Date(game.lastRemindedAt) > new Date(game.updatedAt)
      ? game.lastRemindedAt
      : game.updatedAt;
  const hoursSinceLastActivity = (Date.now() - new Date(lastActivity).getTime()) / 3_600_000;
  if (hoursSinceLastActivity < 24) {
    return reply.code(400).send({ error: "Trop tôt pour relancer" });
  }

  await notifyUser(game.currentPlayerId, {
    title: "Scrabble",
    body: `${username} attend que tu joues ton coup !`,
  });
  await markReminded(game.id);
  return { ok: true };
});

app.delete<{ Params: { id: string } }>("/api/games/:id", async (req, reply) => {
  const username = getUsernameFromRequest(req);
  if (!username) return reply.code(401).send({ error: "Non authentifié" });

  // La suppression n'est pas limitée aux joueurs de la partie : l'appli est
  // privée, et chaque joueur ne voit de toute façon que ses propres parties
  // dans la liste.
  await deleteGame(req.params.id);
  return { ok: true };
});

app.get("/api/push/vapid-public-key", async () => ({ publicKey: config.vapid.publicKey }));

app.post<{ Body: { subscription: { endpoint: string; keys: { p256dh: string; auth: string } } } }>(
  "/api/push/subscribe",
  async (req, reply) => {
    const username = getUsernameFromRequest(req);
    if (!username) return reply.code(401).send({ error: "Non authentifié" });
    const subscription = req.body?.subscription;
    if (!isPushSubscription(subscription)) return reply.code(400).send({ error: "Abonnement invalide" });
    if (!pushSubscriptionLimiter.hit(username)) return reply.code(429).send({ error: TOO_MANY_REQUESTS });
    await saveSubscription(username, subscription);
    return { ok: true };
  },
);

/** What a browser's PushManager hands out: an https endpoint and two short keys. */
function isPushSubscription(value: unknown): value is PushSubscriptionRow {
  const { endpoint, keys } = (value ?? {}) as Partial<PushSubscriptionRow>;
  const isShortString = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;
  return (
    isShortString(endpoint, 2000) &&
    endpoint!.startsWith("https://") &&
    isShortString(keys?.p256dh, 200) &&
    isShortString(keys?.auth, 200)
  );
}

await app.ready();
setupSocket(app, app.server);

app.listen({ port: config.port, host: "0.0.0.0" }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});
