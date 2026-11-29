import { describe, expect, it } from "vitest";
import { BOARD_SIZE, CENTER_CELL, createEmptyBoard } from "./board.js";

describe("createEmptyBoard", () => {
  const board = createEmptyBoard();
  const cells = board.flat();

  it("is an empty 15x15 grid whose cells know their position", () => {
    expect(BOARD_SIZE).toBe(15);
    expect(board).toHaveLength(15);
    for (const line of board) expect(line).toHaveLength(15);
    expect(cells.every((c) => c.letter === null && !c.isBlank)).toBe(true);
    expect(board[3][11]).toMatchObject({ row: 3, col: 11 });
  });

  it("has the standard number of premium squares", () => {
    const count = (bonus: string) => cells.filter((c) => c.bonus === bonus).length;
    expect(count("TW")).toBe(8);
    expect(count("DW")).toBe(16);
    expect(count("TL")).toBe(12);
    expect(count("DL")).toBe(24);
    expect(count("CENTER")).toBe(1);
  });

  it("puts the centre star on H8 and triple words in the corners", () => {
    expect(CENTER_CELL).toEqual({ row: 7, col: 7 });
    expect(board[7][7].bonus).toBe("CENTER");
    for (const [r, c] of [
      [0, 0],
      [0, 14],
      [14, 0],
      [14, 14],
    ]) {
      expect(board[r][c].bonus).toBe("TW");
    }
  });

  it("lays premium squares out symmetrically", () => {
    for (const { row, col, bonus } of cells) {
      expect(board[col][row].bonus).toBe(bonus);
      expect(board[14 - row][col].bonus).toBe(bonus);
      expect(board[row][14 - col].bonus).toBe(bonus);
    }
  });
});
