import { describe, expect, it } from "vitest";
import { createEmptyBoard } from "./board.js";
import { MoveError, validateAndExtractWords } from "./rules.js";
import { boardWith, dictionary, tiles, wordAt } from "./test-helpers.js";

const isValidWord = dictionary("MOT", "MOTS", "MOTO", "SOL", "TA", "SA", "OS");

function validate(board: ReturnType<typeof createEmptyBoard>, placed: ReturnType<typeof tiles>, isFirstMove = false) {
  return validateAndExtractWords(board, placed, isFirstMove, isValidWord);
}

/** Asserts the placement is refused with a MoveError matching `message`. */
function expectRefused(run: () => unknown, message: RegExp) {
  expect(run).toThrow(MoveError);
  expect(run).toThrow(message);
}

describe("validateAndExtractWords", () => {
  describe("first move", () => {
    const empty = createEmptyBoard();

    it("accepts a word across the centre square", () => {
      expect(validate(empty, tiles("MOT", 7, 6), true)).toEqual([wordAt(7, 6, 3)]);
    });

    it("accepts a word down through the centre square", () => {
      expect(validate(empty, tiles("MOT", 5, 7, "V"), true)).toEqual([wordAt(5, 7, 3, "V")]);
    });

    it("refuses a word that misses the centre square", () => {
      expectRefused(() => validate(empty, tiles("MOT", 7, 8), true), /case centrale/);
      expectRefused(() => validate(empty, tiles("MOT", 6, 6), true), /case centrale/);
    });

    it("still requires the centre while the board is empty, whatever the flag says", () => {
      expectRefused(() => validate(empty, tiles("MOT", 0, 0), false), /case centrale/);
    });

    it("refuses a single tile: a word needs two letters", () => {
      expectRefused(() => validate(empty, tiles("A", 7, 7), true), /au moins deux lettres/);
    });
  });

  describe("placement", () => {
    const board = boardWith(tiles("MOT", 7, 6));

    it("refuses an empty move", () => {
      expectRefused(() => validate(board, []), /Aucune tuile/);
    });

    it("refuses a tile outside the board", () => {
      expectRefused(() => validate(board, tiles("TA", 7, 14)), /hors plateau/);
      expectRefused(() => validate(board, tiles("A", -1, 7)), /hors plateau/);
    });

    it("refuses a tile on an occupied square", () => {
      expectRefused(() => validate(board, tiles("S", 7, 8)), /occupe déjà/);
    });

    it("refuses two tiles on the same square", () => {
      expectRefused(() => validate(board, [...tiles("S", 7, 9), ...tiles("S", 7, 9)]), /même case/);
    });

    it("refuses tiles that are not on a single row or column", () => {
      expectRefused(() => validate(board, [...tiles("S", 7, 9), ...tiles("A", 8, 8)]), /alignées/);
    });

    it("refuses a gap between the tiles", () => {
      expectRefused(() => validate(board, [...tiles("S", 7, 9), ...tiles("A", 7, 11)]), /trou/);
      expectRefused(() => validate(board, [...tiles("A", 8, 8), ...tiles("S", 10, 8)]), /trou/);
    });

    it("lets tiles already on the board fill the gap", () => {
      // M and T on either side of an O already there.
      const around = boardWith(tiles("O", 7, 7));
      expect(validate(around, [...tiles("M", 7, 6), ...tiles("T", 7, 8)])).toEqual([wordAt(7, 6, 3)]);
    });

    it("does not modify the board", () => {
      const before = structuredClone(board);
      validate(board, tiles("S", 7, 9));
      expect(board).toEqual(before);
    });
  });

  describe("connection to the tiles on the board", () => {
    const board = boardWith(tiles("MOT", 7, 6));

    it("refuses a word that touches nothing", () => {
      expectRefused(() => validate(board, tiles("SOL", 10, 2)), /connecté/);
    });

    it("refuses a word that only touches by a corner", () => {
      expectRefused(() => validate(board, tiles("SOL", 8, 9)), /connecté/);
    });

    it("accepts a word extending an existing one", () => {
      expect(validate(board, tiles("S", 7, 9))).toEqual([wordAt(7, 6, 4)]);
    });

    it("accepts a word crossing an existing one", () => {
      // S above and L below the O of MOT.
      const placed = [...tiles("S", 6, 7), ...tiles("L", 8, 7)];
      expect(validate(board, placed)).toEqual([wordAt(6, 7, 3, "V")]);
    });
  });

  describe("words formed", () => {
    const board = boardWith(tiles("MOT", 7, 6));

    it("returns the main word first, then each perpendicular word", () => {
      // SOL down from the end of MOT: the S also turns MOT into MOTS.
      expect(validate(board, tiles("SOL", 7, 9, "V"))).toEqual([wordAt(7, 9, 3, "V"), wordAt(7, 6, 4)]);
    });

    it("finds the word made by a single tile, in either direction", () => {
      expect(validate(board, tiles("A", 8, 8))).toEqual([wordAt(7, 8, 2, "V")]); // TA
      expect(validate(board, tiles("O", 7, 9))).toEqual([wordAt(7, 6, 4)]); // MOTO
    });

    it("returns both words when a single tile makes two", () => {
      // An A hangs under the T of MOT; an S under the O makes SA and OS.
      const corner = boardWith(tiles("MOT", 7, 6), tiles("A", 8, 8));
      expect(validate(corner, tiles("S", 8, 7))).toEqual([wordAt(8, 7, 2), wordAt(7, 7, 2, "V")]);
    });
  });

  describe("dictionary", () => {
    const board = boardWith(tiles("MOT", 7, 6));

    it("refuses a main word that is not in the dictionary", () => {
      expectRefused(() => validate(createEmptyBoard(), tiles("MTO", 7, 6), true), /"MTO" n'est pas un mot valide/);
    });

    it("refuses the move when a perpendicular word is not in the dictionary", () => {
      // SOL right under MOT is a word, but it stacks MS, OO and TL.
      expectRefused(() => validate(board, tiles("SOL", 8, 6)), /"MS" n'est pas un mot valide/);
    });

    it("checks whole words, including the letters already on the board", () => {
      const seen: string[] = [];
      validateAndExtractWords(board, tiles("SOL", 7, 9, "V"), false, (word) => {
        seen.push(word);
        return true;
      });
      expect(seen).toEqual(["SOL", "MOTS"]);
    });

    it("uses the injected dictionary only", () => {
      expect(validateAndExtractWords(board, tiles("X", 7, 9), false, () => true)).toEqual([wordAt(7, 6, 4)]);
      expectRefused(() => validateAndExtractWords(board, tiles("S", 7, 9), false, () => false), /"MOTS"/);
    });
  });
});
