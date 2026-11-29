/**
 * The players as `viewer` sees them: themselves first, then the others in
 * turn order starting with whoever plays right after them.
 */
export function playersFrom<T extends { username: string }>(players: T[], viewer: string): T[] {
  const start = players.findIndex((p) => p.username === viewer);
  if (start === -1) return players;
  return [...players.slice(start), ...players.slice(0, start)];
}

/** Which of the three player colors (see styles.css) a player is shown in. */
export type PlayerAccent = "accent" | "third" | "fourth";

/**
 * Colors are relative to the logged-in player: they and the next player stay
 * red, the third one in their view (playersFrom) gets the blue accent and the
 * fourth one the green accent. So each opponent has a color of their own, and
 * the viewer is always red.
 */
export function accentFor(players: { username: string }[], viewer: string, username: string | undefined): PlayerAccent {
  const seat = playersFrom(players, viewer).findIndex((p) => p.username === username);
  if (seat === 2) return "third";
  if (seat === 3) return "fourth";
  return "accent";
}

/** ` base--third` or ` base--fourth`, to append to `base`, for the players who are not red. */
export function accentClass(base: string, accent: PlayerAccent): string {
  return accent === "accent" ? "" : ` ${base}--${accent}`;
}

/** Same modifier as accentClass, for an element that has no class of its own. */
export function accentOnlyClass(base: string, accent: PlayerAccent): string | undefined {
  return accent === "accent" ? undefined : `${base}--${accent}`;
}
