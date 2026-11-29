import { describe, expect, it } from "vitest";
import { createEmptyBoard } from "./board.js";
import { scoreMove } from "./scoring.js";
import { boardWith, tiles, wordAt } from "./test-helpers.js";

// Values used below: K=10, M=2, P=3, every other letter of these words is 1.

describe("scoreMove", () => {
  describe("premium squares", () => {
    const empty = createEmptyBoard();
    const scoreOf = (word: string, row: number, col: number) =>
      scoreMove(empty, [wordAt(row, col, word.length)], tiles(word, row, col)).totalScore;

    it("adds up the letter values on plain squares", () => {
      expect(scoreOf("MOT", 4, 5)).toBe(4);
    });

    it("doubles a letter placed on a double-letter square", () => {
      expect(scoreOf("KA", 7, 3)).toBe(10 * 2 + 1);
    });

    it("triples a letter placed on a triple-letter square", () => {
      expect(scoreOf("KA", 5, 5)).toBe(10 * 3 + 1);
    });

    it("doubles the word on a double-word square", () => {
      expect(scoreOf("KA", 4, 4)).toBe((10 + 1) * 2);
    });

    it("doubles the word on the centre square", () => {
      expect(scoreOf("KA", 7, 7)).toBe((10 + 1) * 2);
    });

    it("triples the word on a triple-word square", () => {
      expect(scoreOf("KA", 0, 0)).toBe((10 + 1) * 3);
    });

    it("applies letter premiums before word premiums", () => {
      // M on the triple word (0,0), S on the double letter (0,3).
      expect(scoreOf("MOTS", 0, 0)).toBe((2 + 1 + 1 + 1 * 2) * 3);
    });

    it("multiplies word premiums together", () => {
      // PIRATES across both double words of row 4, around an A already there.
      const board = boardWith(tiles("A", 4, 7));
      const placed = [...tiles("PIR", 4, 4), ...tiles("TES", 4, 8)];
      const result = scoreMove(board, [wordAt(4, 4, 7)], placed);
      expect(result.totalScore).toBe(9 * 2 * 2);
    });
  });

  describe("tiles already on the board", () => {
    it("count at face value: their premium square is not reused", () => {
      // MOT sits on the triple word (0,0); the new S lands on a double letter.
      const board = boardWith(tiles("MOT", 0, 0));
      const result = scoreMove(board, [wordAt(0, 0, 4)], tiles("S", 0, 3));
      expect(result.totalScore).toBe(2 + 1 + 1 + 1 * 2);
    });

    it("do not double the word again on the centre square", () => {
      const board = boardWith(tiles("MOT", 7, 6));
      const result = scoreMove(board, [wordAt(7, 6, 4)], tiles("S", 7, 9));
      expect(result.totalScore).toBe(5);
    });
  });

  describe("secondary words", () => {
    it("scores every word formed and sums them", () => {
      // SOL played downwards from the end of MOT also makes MOTS.
      const board = boardWith(tiles("MOT", 7, 6));
      const placed = tiles("SOL", 7, 9, "V"); // L on the triple letter (9,9)
      const result = scoreMove(board, [wordAt(7, 9, 3, "V"), wordAt(7, 6, 4)], placed);
      expect(result.words).toEqual([
        { word: "SOL", cells: wordAt(7, 9, 3, "V").cells, score: 1 + 1 + 1 * 3 },
        { word: "MOTS", cells: wordAt(7, 6, 4).cells, score: 5 },
      ]);
      expect(result.totalScore).toBe(10);
    });

    it("applies a new tile's premium to each word it belongs to", () => {
      // The S on the double word (4,4) is shared by SOL and MOTS.
      const board = boardWith(tiles("MOT", 4, 1));
      const placed = tiles("SOL", 4, 4, "V");
      const result = scoreMove(board, [wordAt(4, 4, 3, "V"), wordAt(4, 1, 4)], placed);
      expect(result.words.map((w) => w.score)).toEqual([3 * 2, 5 * 2]);
      expect(result.totalScore).toBe(16);
    });
  });

  describe("scrabble bonus", () => {
    it("adds 50 points when 7 tiles are placed", () => {
      const result = scoreMove(createEmptyBoard(), [wordAt(7, 4, 7)], tiles("PIRATES", 7, 4));
      expect(result.bingo).toBe(true);
      expect(result.totalScore).toBe(9 * 2 + 50);
    });

    it("is not awarded for a 7-letter word made with only 6 new tiles", () => {
      const board = boardWith(tiles("A", 7, 7));
      const placed = [...tiles("PIR", 7, 4), ...tiles("TES", 7, 8)];
      const result = scoreMove(board, [wordAt(7, 4, 7)], placed);
      expect(result.bingo).toBe(false);
      expect(result.totalScore).toBe(9);
    });

    it("is added once, not per word", () => {
      // PIRATES on row 8 under an existing A: also forms the two-letter AP.
      const board = boardWith(tiles("A", 7, 7));
      const placed = tiles("PIRATES", 8, 7);
      const result = scoreMove(board, [wordAt(8, 7, 7), wordAt(7, 7, 2, "V")], placed);
      // (8,8) and (8,12) are double letters: I and E count twice.
      expect(result.totalScore).toBe(9 + 2 + (1 + 3) + 50);
    });
  });

  describe("blanks", () => {
    it("are worth 0 points", () => {
      const result = scoreMove(createEmptyBoard(), [wordAt(4, 5, 2)], tiles("kA", 4, 5));
      expect(result.totalScore).toBe(1);
      expect(result.words[0].word).toBe("KA");
    });

    it("stay at 0 on a letter premium", () => {
      const result = scoreMove(createEmptyBoard(), [wordAt(5, 5, 2)], tiles("kA", 5, 5));
      expect(result.totalScore).toBe(1);
    });

    it("still trigger the word premium they are placed on", () => {
      const result = scoreMove(createEmptyBoard(), [wordAt(4, 4, 2)], tiles("kA", 4, 4));
      expect(result.totalScore).toBe((0 + 1) * 2);
    });

    it("stay at 0 once on the board", () => {
      const board = boardWith(tiles("k", 4, 5));
      const result = scoreMove(board, [wordAt(4, 5, 2)], tiles("A", 4, 6));
      expect(result.totalScore).toBe(1);
    });
  });
});
