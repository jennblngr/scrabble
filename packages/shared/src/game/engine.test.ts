import { describe, expect, it } from "vitest";
import type { PlacedTile } from "../types.js";
import {
  applyExchange,
  applyPass,
  applyPlace,
  createGame,
  previewPlace,
  toPublicState,
  type InternalGame,
} from "./engine.js";
import { MoveError } from "./rules.js";
import { dictionary, rack, tilesFromRack } from "./test-helpers.js";

const isValidWord = dictionary("MOT", "MOTS", "SOL", "ETE", "KA");
const NAMES = ["alice", "bob", "carol"];

/** A game with known racks (one string per player, "?" = blank) and a known bag. */
function setup(racks: string[], bag: string[] = ["X", "Y", "Z", "W", "K"]): InternalGame {
  const game = createGame("g1", NAMES.slice(0, racks.length));
  game.players.forEach((p, i) => (p.rack = rack(racks[i], `${p.username}-`)));
  game.bag = [...bag];
  return game;
}

const player = (game: InternalGame, username: string) => game.players.find((p) => p.username === username)!;
const letters = (game: InternalGame, username: string) => player(game, username).rack.map((t) => t.letter);

/** `username` plays `word` with tiles from their rack. */
function play(game: InternalGame, username: string, word: string, row: number, col: number, dir: "H" | "V" = "H") {
  return applyPlace(game, username, tilesFromRack(player(game, username).rack, word, row, col, dir), isValidWord);
}

function expectRefused(run: () => unknown, message: RegExp) {
  expect(run).toThrow(MoveError);
  expect(run).toThrow(message);
}

describe("createGame", () => {
  it("deals 7 tiles to each player from a 102-tile bag", () => {
    const game = createGame("g1", ["alice", "bob"]);
    expect(game.players.map((p) => p.rack.length)).toEqual([7, 7]);
    expect(game.bag).toHaveLength(102 - 14);
    expect(createGame("g2", NAMES).bag).toHaveLength(102 - 21);
  });

  it("starts in progress, on the first player's turn, with an empty board and no score", () => {
    const game = createGame("g1", ["alice", "bob"]);
    expect(game).toMatchObject({
      id: "g1",
      status: "in_progress",
      currentPlayerId: "alice",
      consecutivePasses: 0,
      isFirstMove: true,
      lastMove: null,
      recentMoves: [],
    });
    expect(game.players.map((p) => [p.username, p.score])).toEqual([
      ["alice", 0],
      ["bob", 0],
    ]);
    expect(game.board.flat().every((c) => c.letter === null)).toBe(true);
  });

  it("needs 2 to 4 players", () => {
    expect(() => createGame("g1", ["alice"])).toThrow();
    expect(createGame("g1", ["a", "b", "c", "d"]).bag).toHaveLength(102 - 28);
    expect(() => createGame("g1", ["a", "b", "c", "d", "e"])).toThrow();
  });
});

describe("toPublicState", () => {
  it("exposes the number of tiles left, not the bag itself", () => {
    const state = toPublicState(setup(["MOTSAEI", "SOLEEEE"]), "alice");
    expect(state.bagCount).toBe(5);
    expect(state).not.toHaveProperty("bag");
  });

  it("only shows the viewer their own rack", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    const racks = (viewer: string) => toPublicState(game, viewer).players.map((p) => p.rack.map((t) => t.letter));

    expect(racks("alice")).toEqual([["M", "O", "T", "S", "A", "E", "I"], []]);
    expect(racks("bob")).toEqual([[], ["S", "O", "L", "E", "E", "E", "E"]]);
    expect(racks("mallory")).toEqual([[], []]);
    // The game itself keeps every rack.
    expect(letters(game, "bob")).toHaveLength(7);
  });
});

describe("applyPlace", () => {
  it("puts the tiles on the board and scores the move", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    const result = play(game, "alice", "MOT", 7, 6);

    expect(result.totalScore).toBe((2 + 1 + 1) * 2); // centre square doubles
    expect(player(game, "alice").score).toBe(8);
    expect(game.board[7].slice(6, 9).map((c) => c.letter)).toEqual(["M", "O", "T"]);
    expect(game.isFirstMove).toBe(false);
  });

  it("refills the rack from the bag", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    play(game, "alice", "MOT", 7, 6);

    expect(letters(game, "alice")).toEqual(["S", "A", "E", "I", "K", "W", "Z"]);
    expect(game.bag).toEqual(["X", "Y"]);
  });

  it("hands the turn to the next player, back to the first after the last", () => {
    const game = setup(["MOTSAEI", "SOLEEEE", "KAEEEEE"]);
    play(game, "alice", "MOT", 7, 6);
    expect(game.currentPlayerId).toBe("bob");
    play(game, "bob", "SOL", 7, 9, "V");
    expect(game.currentPlayerId).toBe("carol");
    applyPass(game, "carol");
    expect(game.currentPlayerId).toBe("alice");
  });

  it("adds the secondary words to the score on later moves", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    play(game, "alice", "MOT", 7, 6);
    const result = play(game, "bob", "SOL", 7, 9, "V");

    expect(result.words.map((w) => w.word)).toEqual(["SOL", "MOTS"]);
    expect(player(game, "bob").score).toBe(5 + 5); // L on a triple letter; MOT's centre bonus is spent
  });

  it("records the move as the last move", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    play(game, "alice", "MOT", 7, 6);

    const lastMove = {
      username: "alice",
      words: ["MOT"],
      score: 8,
      cells: [
        { row: 7, col: 6 },
        { row: 7, col: 7 },
        { row: 7, col: 8 },
      ],
    };
    expect(game.lastMove).toEqual(lastMove);
    expect(game.recentMoves).toEqual([{ ...lastMove, kind: "place", tileCount: 3 }]);
  });

  it("plays a blank as the chosen letter, for 0 points", () => {
    const game = setup(["M?TSAEI", "SOLEEEE"]);
    const result = play(game, "alice", "MoT", 7, 6);

    expect(result.totalScore).toBe((2 + 0 + 1) * 2);
    expect(game.board[7][7]).toMatchObject({ letter: "O", isBlank: true });
    expect(letters(game, "alice")).not.toContain("");
  });

  describe("refuses", () => {
    it("a move out of turn", () => {
      const game = setup(["MOTSAEI", "MOTSAEI"]);
      expectRefused(() => play(game, "bob", "MOT", 7, 6), /pas ton tour/);
    });

    it("a tile that is not in the player's rack", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      const bobsTiles = tilesFromRack(player(game, "bob").rack, "SOL", 7, 6);
      expectRefused(() => applyPlace(game, "alice", bobsTiles, isValidWord), /pas dans ton chevalet/);
    });

    it("a tile played as another letter", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      const placed = tilesFromRack(player(game, "alice").rack, "MOT", 7, 6);
      placed[2] = { ...placed[2], rackTileId: "alice-3" }; // the S tile, announced as a T
      expectRefused(() => applyPlace(game, "alice", placed, isValidWord), /ne correspond pas/);
    });

    it("a regular tile played as a blank", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      const placed = tilesFromRack(player(game, "alice").rack, "MOT", 7, 6);
      placed[1] = { ...placed[1], isBlank: true };
      expectRefused(() => applyPlace(game, "alice", placed, isValidWord), /pas un joker/);
    });

    it("an illegal placement or an unknown word, leaving the game as it was", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      const before = structuredClone(game);

      expectRefused(() => play(game, "alice", "MOT", 0, 0), /case centrale/);
      expectRefused(() => play(game, "alice", "TOM", 7, 6), /"TOM" n'est pas un mot valide/);
      expect(game).toEqual(before);
    });

    it("the same rack tile placed on two squares", () => {
      // The single E of the rack laid twice to spell ETE.
      const game = setup(["ETMOSAI", "SOLEEEE"]);
      const before = structuredClone(game);
      const [e, t] = tilesFromRack(player(game, "alice").rack, "ET", 7, 6);
      const placed: PlacedTile[] = [e, t, { ...e, col: 8 }];

      expectRefused(() => applyPlace(game, "alice", placed, isValidWord), /même tuile/);
      expect(game).toEqual(before);
    });

    it("a blank that was not given a letter", () => {
      // Unassigned, the blank would sit between O and T without counting in MOT.
      const game = setup(["MOT?AEI", "SOLEEEE"]);
      const [m, o, t] = tilesFromRack(player(game, "alice").rack, "MOT", 7, 6);
      const blank: PlacedTile = { row: 7, col: 8, letter: "", isBlank: true, rackTileId: "alice-3" };
      const placed = [m, o, blank, { ...t, col: 9 }];

      expectRefused(() => applyPlace(game, "alice", placed, isValidWord), /lettre de A à Z/);
    });

    it("an unassigned blank passed off as a regular tile", () => {
      const game = setup(["MOT?AEI", "SOLEEEE"]);
      const [m, o, t] = tilesFromRack(player(game, "alice").rack, "MOT", 7, 6);
      const blank: PlacedTile = { row: 7, col: 8, letter: "", isBlank: false, rackTileId: "alice-3" };

      expectRefused(() => applyPlace(game, "alice", [m, o, blank, { ...t, col: 9 }], isValidWord), /lettre de A à Z/);
    });

    it.each(["MO", "o", "É", "1", " "])("a blank played as %j", (letter) => {
      const game = setup(["M?TSAEI", "SOLEEEE"]);
      const placed = tilesFromRack(player(game, "alice").rack, "MoT", 7, 6);
      placed[1] = { ...placed[1], letter };

      expectRefused(() => applyPlace(game, "alice", placed, () => true), /lettre de A à Z/);
    });
  });
});

describe("previewPlace", () => {
  it("scores a legal placement without playing it", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    const before = structuredClone(game);
    const placed = tilesFromRack(player(game, "alice").rack, "MOT", 7, 6);

    expect(previewPlace(game, placed, isValidWord)?.totalScore).toBe(8);
    expect(game).toEqual(before);
  });

  it("has no preview for an illegal placement", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    const placed = tilesFromRack(player(game, "alice").rack, "MOT", 0, 0);
    expect(previewPlace(game, placed, isValidWord)).toBeNull();
  });
});

describe("applyPass", () => {
  it("hands the turn over without touching racks, bag or scores", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    applyPass(game, "alice");

    expect(game.currentPlayerId).toBe("bob");
    expect(game.consecutivePasses).toBe(1);
    expect(letters(game, "alice").join("")).toBe("MOTSAEI");
    expect(game.bag).toHaveLength(5);
    expect(game.players.map((p) => p.score)).toEqual([0, 0]);
    expect(game.recentMoves).toEqual([
      { username: "alice", kind: "pass", words: [], score: 0, cells: [], tileCount: 0 },
    ]);
  });

  it("leaves the first move still to be played through the centre", () => {
    const game = setup(["MOTSAEI", "MOTSAEI"]);
    applyPass(game, "alice");
    expectRefused(() => play(game, "bob", "MOT", 0, 0), /case centrale/);
  });

  it("is refused out of turn", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    expectRefused(() => applyPass(game, "bob"), /pas ton tour/);
  });
});

describe("applyExchange", () => {
  it("swaps the chosen tiles with the bag and hands the turn over", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"], ["X", "Y", "Z", "W", "K", "J", "Q"]);
    const allLetters = () => [...letters(game, "alice"), ...game.bag].sort();
    const before = allLetters();

    applyExchange(game, "alice", ["alice-0", "alice-1"]); // M and O

    const aliceRack = player(game, "alice").rack;
    expect(aliceRack).toHaveLength(7);
    expect(aliceRack.slice(0, 5).map((t) => t.letter)).toEqual(["T", "S", "A", "E", "I"]);
    expect(aliceRack.map((t) => t.id)).not.toContain("alice-0");
    expect(aliceRack.map((t) => t.id)).not.toContain("alice-1");
    expect(game.bag).toHaveLength(7);
    expect(allLetters()).toEqual(before);

    expect(game.currentPlayerId).toBe("bob");
    expect(game.consecutivePasses).toBe(1);
    expect(player(game, "alice").score).toBe(0);
    expect(game.recentMoves).toEqual([
      { username: "alice", kind: "exchange", words: [], score: 0, cells: [], tileCount: 2 },
    ]);
  });

  it("is refused when the bag holds fewer tiles than are exchanged", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"], ["X"]);
    const before = structuredClone(game);

    expectRefused(() => applyExchange(game, "alice", ["alice-0", "alice-1"]), /Pas assez de tuiles/);
    expect(game).toEqual(before);
  });

  it("is refused for tiles that are not in the player's rack", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    expectRefused(() => applyExchange(game, "alice", ["bob-0"]), /pas dans ton chevalet/);
    expectRefused(() => applyExchange(game, "alice", ["alice-0", "alice-0"]), /pas dans ton chevalet/);
  });

  it("is refused out of turn", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    expectRefused(() => applyExchange(game, "bob", ["bob-0"]), /pas ton tour/);
  });
});

describe("recent moves", () => {
  it("keeps one turn in a 2-player game", () => {
    const game = setup(["MOTSAEI", "SOLEEEE"]);
    applyPass(game, "alice");
    applyPass(game, "bob");
    expect(game.recentMoves.map((m) => m.username)).toEqual(["bob"]);
  });

  it("keeps two turns in a 3-player game", () => {
    const game = setup(["MOTSAEI", "SOLEEEE", "KAEEEEE"]);
    applyPass(game, "alice");
    applyPass(game, "bob");
    applyPass(game, "carol");
    expect(game.recentMoves.map((m) => m.username)).toEqual(["bob", "carol"]);
  });
});

describe("end of the game", () => {
  describe("when a player goes out with the bag empty", () => {
    it("ends the game and gives them the value of the opponent's rack", () => {
      const game = setup(["MOT", "KA?"], []);
      play(game, "alice", "MOT", 7, 6);

      expect(game.status).toBe("finished");
      expect(player(game, "alice").score).toBe(8 + 11); // K=10, A=1, blank=0
      expect(player(game, "bob").score).toBe(-11);
    });

    it("counts every opponent's rack in a 3-player game", () => {
      const game = setup(["MOT", "KA?", "ZZ"], []);
      play(game, "alice", "MOT", 7, 6);

      expect(game.players.map((p) => p.score)).toEqual([8 + 11 + 20, -11, -20]);
    });

    it("does not end while the player still holds tiles", () => {
      const game = setup(["MOTS", "KA?"], []);
      play(game, "alice", "MOT", 7, 6);

      expect(game.status).toBe("in_progress");
      expect(game.currentPlayerId).toBe("bob");
      expect(player(game, "alice").score).toBe(8);
    });

    it("does not end while the bag can still refill the rack", () => {
      const game = setup(["MOT", "KA?"], ["X"]);
      play(game, "alice", "MOT", 7, 6);

      expect(game.status).toBe("in_progress");
      expect(letters(game, "alice")).toEqual(["X"]);
    });
  });

  describe("when nobody plays a tile for two rounds", () => {
    it("ends the game and takes each player's rack off their score", () => {
      const game = setup(["KA?EEEE", "MOTSOLE"]);
      player(game, "alice").score = 20;

      applyPass(game, "alice");
      applyPass(game, "bob");
      applyPass(game, "alice");
      expect(game.status).toBe("in_progress");
      applyPass(game, "bob");

      expect(game.status).toBe("finished");
      expect(player(game, "alice").score).toBe(20 - 15);
      expect(player(game, "bob").score).toBe(-8);
    });

    it("takes six turns in a 3-player game", () => {
      const game = setup(["MOTSAEI", "SOLEEEE", "KAEEEEE"]);
      for (let i = 0; i < 5; i++) applyPass(game, game.currentPlayerId);
      expect(game.status).toBe("in_progress");
      applyPass(game, game.currentPlayerId);
      expect(game.status).toBe("finished");
    });

    it("counts exchanges like passes", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      applyPass(game, "alice");
      applyExchange(game, "bob", ["bob-0"]);
      applyPass(game, "alice");
      applyExchange(game, "bob", [player(game, "bob").rack[0].id]);

      expect(game.status).toBe("finished");
    });

    it("starts counting again after a word is played", () => {
      const game = setup(["MOTSAEI", "SOLEEEE"]);
      applyPass(game, "alice");
      applyPass(game, "bob");
      applyPass(game, "alice");
      play(game, "bob", "SOL", 7, 7);
      expect(game.consecutivePasses).toBe(0);

      applyPass(game, "alice");
      applyPass(game, "bob");
      applyPass(game, "alice");
      expect(game.status).toBe("in_progress");
    });
  });

  it("refuses any further turn", () => {
    const game = setup(["MOT", "KA?"], []);
    play(game, "alice", "MOT", 7, 6);

    expectRefused(() => applyPass(game, "bob"), /partie est terminée/);
    expectRefused(() => applyExchange(game, "bob", []), /partie est terminée/);
    expectRefused(() => play(game, "bob", "KA", 8, 6), /partie est terminée/);
  });
});
