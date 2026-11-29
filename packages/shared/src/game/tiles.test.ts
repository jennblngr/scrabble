import { describe, expect, it } from "vitest";
import { BLANK, LETTER_DATA, LETTER_VALUES, RACK_SIZE } from "../letters.js";
import { createBag, drawTiles, fillRack } from "./tiles.js";
import { rack } from "./test-helpers.js";

// The official French distribution: letter → [number of tiles, value].
const FRENCH: Record<string, [number, number]> = {
  A: [9, 1],
  B: [2, 3],
  C: [2, 3],
  D: [3, 2],
  E: [15, 1],
  F: [2, 4],
  G: [2, 2],
  H: [2, 4],
  I: [8, 1],
  J: [1, 8],
  K: [1, 10],
  L: [5, 1],
  M: [3, 2],
  N: [6, 1],
  O: [6, 1],
  P: [2, 3],
  Q: [1, 8],
  R: [6, 1],
  S: [6, 1],
  T: [6, 1],
  U: [6, 1],
  V: [2, 4],
  W: [1, 10],
  X: [1, 10],
  Y: [1, 10],
  Z: [1, 10],
  "": [2, 0],
};

function countLetters(letters: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const l of letters) counts[l] = (counts[l] ?? 0) + 1;
  return counts;
}

describe("French letter distribution", () => {
  it("has 102 tiles, two of them blanks", () => {
    expect(LETTER_DATA.reduce((sum, l) => sum + l.count, 0)).toBe(102);
    expect(LETTER_DATA.find((l) => l.letter === BLANK)?.count).toBe(2);
  });

  it("gives every letter its official count and value", () => {
    const actual = Object.fromEntries(LETTER_DATA.map((l) => [l.letter, [l.count, l.value]]));
    expect(actual).toEqual(FRENCH);
    expect(LETTER_DATA).toHaveLength(27);
  });

  it("exposes the values by letter, blanks being worth 0", () => {
    expect(LETTER_VALUES).toEqual(Object.fromEntries(Object.entries(FRENCH).map(([l, [, value]]) => [l, value])));
    expect(LETTER_VALUES[BLANK]).toBe(0);
  });

  it("uses 7-tile racks", () => {
    expect(RACK_SIZE).toBe(7);
  });
});

describe("createBag", () => {
  it("contains every tile of the distribution", () => {
    const bag = createBag();
    expect(bag).toHaveLength(102);
    expect(countLetters(bag)).toEqual(Object.fromEntries(Object.entries(FRENCH).map(([l, [count]]) => [l, count])));
  });
});

describe("drawTiles", () => {
  it("takes tiles from the end of the bag without mutating it", () => {
    const bag = ["A", "B", "C", "D"];
    const { drawn, remaining } = drawTiles(bag, 2);
    expect(drawn.map((t) => t.letter)).toEqual(["D", "C"]);
    expect(remaining).toEqual(["A", "B"]);
    expect(bag).toEqual(["A", "B", "C", "D"]);
  });

  it("gives each drawn tile its own id", () => {
    const { drawn } = drawTiles(createBag(), 102);
    expect(new Set(drawn.map((t) => t.id)).size).toBe(102);
  });

  it("draws what is left when the bag runs short", () => {
    const { drawn, remaining } = drawTiles(["A", "B"], 5);
    expect(drawn).toHaveLength(2);
    expect(remaining).toEqual([]);
  });
});

describe("fillRack", () => {
  it("tops the rack up to 7 tiles, keeping the tiles already there", () => {
    const start = rack("MOT");
    const { rack: filled, bag } = fillRack(["A", "B", "C", "D", "E", "F"], start);
    expect(filled).toHaveLength(7);
    expect(filled.slice(0, 3)).toEqual(start);
    expect(filled.slice(3).map((t) => t.letter)).toEqual(["F", "E", "D", "C"]);
    expect(bag).toEqual(["A", "B"]);
  });

  it("leaves a full rack and the bag untouched", () => {
    const full = rack("MOTSAEI");
    expect(fillRack(["A", "B"], full)).toEqual({ rack: full, bag: ["A", "B"] });
  });

  it("leaves the rack short when the bag is nearly empty", () => {
    const { rack: filled, bag } = fillRack(["A"], rack("MOT"));
    expect(filled.map((t) => t.letter)).toEqual(["M", "O", "T", "A"]);
    expect(bag).toEqual([]);
  });
});
