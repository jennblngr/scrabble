// Fixtures shared by the game engine tests. Excluded from the build.
import type { Board, PlacedTile, RackTile } from "../types.js";
import { createEmptyBoard } from "./board.js";
import type { WordCells } from "./rules.js";

type Dir = "H" | "V";

/**
 * Tiles spelling `word` from (row, col). A lowercase letter is a blank played
 * as that letter.
 */
export function tiles(word: string, row: number, col: number, dir: Dir = "H"): PlacedTile[] {
  return [...word].map((ch, i) => ({
    row: dir === "V" ? row + i : row,
    col: dir === "H" ? col + i : col,
    letter: ch.toUpperCase(),
    isBlank: ch !== ch.toUpperCase(),
    rackTileId: `x${row}-${col}-${i}`,
  }));
}

/** A board on which the given tiles were played on earlier turns. */
export function boardWith(...groups: PlacedTile[][]): Board {
  const board = createEmptyBoard();
  for (const t of groups.flat()) {
    board[t.row][t.col] = { ...board[t.row][t.col], letter: t.letter, isBlank: t.isBlank };
  }
  return board;
}

/** The cells of a `length`-letter word starting at (row, col). */
export function wordAt(row: number, col: number, length: number, dir: Dir = "H"): WordCells {
  return {
    cells: Array.from({ length }, (_, i) => ({
      row: dir === "V" ? row + i : row,
      col: dir === "H" ? col + i : col,
    })),
  };
}

/** A rack holding the given letters, "?" being a blank. */
export function rack(letters: string, idPrefix = "r"): RackTile[] {
  return [...letters].map((ch, i) => ({ id: `${idPrefix}${i}`, letter: ch === "?" ? "" : ch }));
}

/**
 * Like `tiles`, but each tile is taken from `fromRack`: a lowercase letter
 * uses one of the rack's blanks.
 */
export function tilesFromRack(
  fromRack: RackTile[],
  word: string,
  row: number,
  col: number,
  dir: Dir = "H",
): PlacedTile[] {
  const used = new Set<string>();
  return tiles(word, row, col, dir).map((t) => {
    const wanted = t.isBlank ? "" : t.letter;
    const rackTile = fromRack.find((r) => r.letter === wanted && !used.has(r.id));
    if (!rackTile) throw new Error(`No "${wanted}" tile left in the rack`);
    used.add(rackTile.id);
    return { ...t, rackTileId: rackTile.id };
  });
}

/** A dictionary made of the given words only. */
export function dictionary(...words: string[]): (word: string) => boolean {
  const set = new Set(words);
  return (word) => set.has(word);
}
