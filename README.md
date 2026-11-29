# Scrabble à deux

Scrabble francophone en temps réel pour 2 ou 3 joueurs, jouable à distance. PWA (React) + backend Node/Fastify/Socket.io + PostgreSQL, pensé pour un usage strictement privé (comptes connus, nouveaux joueurs uniquement sur invitation, pas d'inscription publique).

## Arborescence

```
packages/
  shared/    types TypeScript partagés, distribution des lettres et moteur de jeu (règles, score), sans dépendance serveur
  backend/   API Fastify, Socket.io, dictionnaire, accès PostgreSQL
  frontend/  PWA React (Vite), plateau, chevalet, connexion temps réel
docker-compose.yml       Postgres seul, pour le développement local
docker-compose.prod.yml  Postgres + backend, pour le VPS (pas de reverse proxy inclus)
nginx/scrabble.conf       config nginx à installer sur le VPS (reverse proxy + TLS via certbot)
```

## Démarrage en local

1. Copier `.env.example` en `.env` et remplir les valeurs (voir ci-dessous pour les mots de passe et les clés VAPID).
2. Lancer Postgres : `docker compose up -d`
3. Installer les dépendances : `npm install` (à la racine, npm workspaces gère les 3 packages)
4. Appliquer le schéma : `npm run db:migrate` (facultatif : le backend l'applique aussi à chaque démarrage, le schéma étant idempotent)
5. Lancer le backend : `npm run dev:backend` (port 4000)
6. Lancer le frontend : `npm run dev:frontend` (Vite proxy `/api` et `/socket.io` vers le backend)

### Lint et formatage

Le style du code est vérifié par ESLint (`eslint.config.js`) et Prettier (`.prettierrc`), installés à la racine pour les 3 packages et les scripts :

- `npm run lint` : lance ESLint sur tout le dépôt. Les erreurs font échouer la commande, les avertissements non.
- `npm run format` : reformate tous les fichiers avec Prettier.
- `npm run format:check` : vérifie le formatage sans rien modifier (c'est la commande utilisée par la CI).

À lancer avant chaque commit : `npm run format`, puis `npm run lint`. Pour que `git blame` ignore les commits de reformatage listés dans `.git-blame-ignore-revs` : `git config blame.ignoreRevsFile .git-blame-ignore-revs` (GitHub le fait automatiquement).

### Générer les mots de passe des joueurs

```
node packages/backend/scripts/hash-password.mjs "motdepasse"
```

Coller le hash obtenu dans `PLAYER1_PASSWORD_HASH` / `PLAYER2_PASSWORD_HASH` du `.env`. Les pseudos (`PLAYER1_USERNAME` / `PLAYER2_USERNAME`) sont aussi affichés comme choix rapides sur la page de connexion, via `GET /api/auth/players`.

### Inviter un joueur / mot de passe oublié

Les autres joueurs n'ont pas besoin d'être configurés dans le `.env` : depuis la liste des parties, le bouton « Inviter un joueur » (icône en haut) génère un lien à lui envoyer, sur lequel il choisit lui-même son mot de passe. Le même panneau, onglet « Mot de passe oublié », génère un lien pour choisir un nouveau mot de passe (y compris pour les 2 joueurs du `.env`, dont le hash est alors remplacé par celui enregistré en base).

Les liens sont de la forme `https://…/#/invitation/<jeton>`, valables 7 jours et utilisables une seule fois ; seul un hash SHA-256 du jeton est stocké (table `invitations`), et les comptes créés vivent dans la table `accounts`. Seul un joueur connecté peut créer un lien.

« Nouvelle partie » ouvre un formulaire : choisir 2 ou 3 joueurs, puis ses adversaires, avant de lancer la partie avec « Commencer la partie ». Le joueur qui crée la partie joue en premier, puis les autres suivent l'ordre des comptes (les 2 joueurs du `.env`, puis les invités par ordre d'arrivée), et dans une partie à 3, les couleurs dépendent du joueur connecté : lui et le joueur suivant restent en rouge, le troisième (celui qui joue juste avant lui) est en bleu. Chaque joueur ne voit que les parties auxquelles il participe.

### Générer les clés VAPID (notifications push)

```
npx web-push generate-vapid-keys
```

Renseigner `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` dans `.env`, et `VITE_VAPID_PUBLIC_KEY` (même valeur publique) si besoin côté build frontend.

## Mode démo public

`https://…/#/demo` ouvre, sans compte, une partie à 2 joueurs contre un adversaire automatique (lien « Essayer la démo » sur la page de connexion). Tout se passe dans le navigateur : la partie vit en mémoire dans l'onglet, sans appel à l'API ni au socket, sans écriture en base et sans notification ; recharger la page relance une partie.

- Le moteur (`packages/shared/src/game`) est le même que celui du serveur ; seul le dictionnaire diffère. La démo valide les mots, et fait jouer l'adversaire, avec une liste réduite embarquée (`packages/frontend/src/demo/words.ts`), ce que le bandeau « Mode démo » signale.
- La page de jeu reçoit une « connexion de partie » (`api/gameConnection.ts`) : Socket.io pour les vraies parties, moteur local (`demo/localConnection.ts`) pour la démo.
- La route est décidée dans `App.tsx` avant tout le reste : tant que la démo est affichée, l'application privée n'est pas montée. `pages/Demo.tsx` et `demo/` ne doivent importer ni `api/auth`, `api/games`, `api/socket`, ni `push`.

## Dictionnaire

`packages/backend/data/dictionary/fr.txt` est un **placeholder** avec une poignée de mots réels pour tester le moteur de jeu de bout en bout. L'ODS (dictionnaire officiel du Scrabble) est sous licence commerciale et n'est pas inclus. Avant de jouer pour de vrai, remplacer ce fichier par une vraie liste de mots français (un mot par ligne, sans accents — les accents sont de toute façon ignorés à la lecture puisque les tuiles du Scrabble n'en portent pas), par exemple issue de Lexique.org/Morphalou ou d'une liste ODS que vous possédez déjà sous licence.

## Déploiement sur le VPS

Ce projet ne fournit pas son propre reverse proxy : sur un VPS mutualisé qui héberge déjà d'autres sites, ports 80/443 sont possédés par le nginx du système, pas par un conteneur dédié. Le backend n'écoute qu'en local (`127.0.0.1:4000`), et nginx fait le lien.

1. Copier le repo sur le VPS, remplir `.env` (avec de vrais secrets — attention, chaque `$` d'un hash bcrypt doit être doublé en `$$`, sinon Docker Compose le corrompt en l'interprétant comme une variable). Pointer le nom de domaine vers l'IP du VPS.
2. Construire le frontend : `npm run build:frontend` (génère `packages/frontend/dist`, servi statiquement par nginx).
3. Lancer la stack : `docker compose -f docker-compose.prod.yml up -d --build`
4. Appliquer le schéma sur la base de prod : `docker compose -f docker-compose.prod.yml exec backend node dist/db/migrate.js`
5. Installer la config nginx et obtenir le certificat TLS :
   ```bash
   sudo cp nginx/scrabble.conf /etc/nginx/sites-available/scrabble.jennblngr.com
   sudo ln -s /etc/nginx/sites-available/scrabble.jennblngr.com /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d scrabble.jennblngr.com
   ```

### Déploiement continu (GitHub Actions)

Les vérifications et le déploiement sont dans deux workflows :

- `.github/workflows/checks.yml` (**Checks**) tourne sur chaque pull request vers `main` :
  1. **Build and test** : `npm ci`, puis `npm run lint` (ESLint) et `npm run format:check` (Prettier), puis `npm run build` (typecheck et build de shared, backend, frontend) et `npm test`. Une erreur ESLint ou un fichier mal formaté fait échouer le job.
  2. **Docker image** : construit l'image du backend avec le même Dockerfile que la production, la démarre avec un Postgres 16 et attend la réponse de `/api/health`.
- `.github/workflows/deploy.yml` (**Deploy**) tourne sur chaque push sur `main` :
  1. **Checks** : relance les deux vérifications ci-dessus. Si l'une casse, rien n'est déployé.
  2. **Deploy to VPS** : connexion SSH au VPS, `git fetch` + `git reset --hard <commit>` dans `/var/www/scrabble`, puis `scripts/deploy.sh` (rebuild du frontend, rebuild/redémarrage du conteneur backend, application du schéma).

Les dépendances sont mises à jour par **Dependabot** (`.github/dependabot.yml`) : chaque lundi matin, il ouvre une PR qui regroupe les mises à jour mineures et correctives des paquets npm, une autre pour les GitHub Actions, et une PR par mise à jour majeure. Ces PR passent par les mêmes checks que les autres : une PR verte peut être fusionnée telle quelle, une PR rouge signale une mise à jour qui casse quelque chose.

Le workflow **Deploy** peut aussi être relancé à la main depuis l'onglet _Actions_ (`workflow_dispatch`). Les secrets applicatifs restent dans le `.env` du VPS (y compris les `VITE_*` lus au build du frontend) : GitHub n'a besoin que de l'accès SSH.

Mise en place (une seule fois) :

1. Sur le VPS, le repo doit être un **clone git** dans `/var/www/scrabble` (pas une copie), capable de faire `git fetch` sans intervention : si le repo est privé, ajouter une _deploy key_ en lecture seule (GitHub → _Settings → Deploy keys_) et cloner en SSH (`git@github.com:jennblngr/scrabble.git`).
2. L'utilisateur utilisé pour le déploiement doit posséder ce dossier, être dans le groupe `docker`, et avoir Node 22 + npm installés.
3. Générer une paire de clés dédiée au déploiement et autoriser la clé publique sur le VPS :
   ```bash
   ssh-keygen -t ed25519 -f scrabble_deploy -N "" -C "github-actions-deploy"
   ssh-copy-id -i scrabble_deploy.pub <user>@<vps>
   ssh-keyscan -p 22 <vps>   # sortie à coller dans VPS_SSH_KNOWN_HOSTS
   ```
4. Dans GitHub → _Settings → Environments_, créer l'environnement `production` et y ajouter les secrets :
   - `VPS_HOST` : IP ou nom d'hôte du VPS
   - `VPS_USER` : utilisateur SSH
   - `VPS_SSH_KEY` : contenu de la clé **privée** `scrabble_deploy`
   - `VPS_SSH_KNOWN_HOSTS` : sortie de `ssh-keyscan`
   - `VPS_PORT` (optionnel, 22 par défaut)
   - variable `VPS_APP_DIR` (optionnelle, `/var/www/scrabble` par défaut)

Pour déployer à la main depuis le VPS : `git fetch origin && git reset --hard origin/main && ./scripts/deploy.sh`.

### Aperçu du frontend par pull request (Cloudflare Pages)

`.github/workflows/preview.yml` (**Preview**) construit le frontend de chaque PR et le publie sur Cloudflare Pages, à une adresse fixe par PR (`https://pr-<numéro>.<projet>.pages.dev`). Le lien vers la démo est posté en commentaire de la PR et mis à jour à chaque push. À la fermeture de la PR, fusionnée ou non, l'aperçu est supprimé de Cloudflare et le commentaire l'indique. Il n'y a pas de backend derrière un aperçu : seule la démo (`#/demo`) y est jouable, la page de connexion affiche une erreur.

Mise en place (une seule fois) :

1. Dans Cloudflare : _My Profile → API Tokens → Create Token → Custom token_, avec la permission _Account → Cloudflare Pages → Edit_ sur le compte.
2. Relever l'_Account ID_ (page d'accueil du compte, ou _Workers & Pages_, colonne de droite).
3. Dans GitHub → _Settings → Secrets and variables → Actions_, ajouter les secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.

Le projet Pages `scrabble-preview` est créé au premier passage. Tant que les secrets sont absents (et sur les PR de Dependabot, qui n'y ont pas accès), le job passe sans rien publier.

## Statut de l'implémentation

Déjà en place :

- Plateau 15x15 avec les cases bonus standard, sac et distribution des lettres françaises (102 tuiles)
- Validation des règles de pose (alignement, connexion, case centrale, mots formés) et calcul du score (bonus lettre/mot, scrabble +50)
- Synchronisation temps réel via Socket.io (pose, passe, échange, chat), persistance PostgreSQL, notifications push Web Push
- PWA installable (manifest + service worker via `vite-plugin-pwa`), plateau zoomable au pincement, pose des tuiles par glisser-déposer tactile (rack ↔ plateau)

À affiner ensuite : gestion des reconnexions/plusieurs parties en parallèle, historique des coups affiché en UI, icônes PWA définitives (celles fournies sont des carrés unis de remplacement).
