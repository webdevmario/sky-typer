import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getHighScores, saveCustomWords } from "../utils/helpers";
import { saveStatus } from "../utils/storage.svelte";
import { game } from "./game.svelte";

const LEVEL_INTRO = 1800;

function press(key: string, extra: KeyboardEventInit = {}): void {
  const e = new KeyboardEvent("keydown", { key, cancelable: true, ...extra });
  game.handleKeydown(e);
  if (!e.defaultPrevented && key.length === 1) game.handleInput(game.inputValue + key);
}

function type(word: string): void {
  for (const letter of word) press(letter);
}

function startPlaying(difficulty: "easy" | "normal" | "hard" = "hard"): void {
  game.goHome();
  game.setDifficulty(difficulty);
  game.setTimePerLevel(120);
  game.setPlayerName(" ann ");
  game.startGame();
  vi.advanceTimersByTime(LEVEL_INTRO);
}

/** Types every word as it appears, until the level ends. */
function clearLevel(): void {
  for (let i = 0; i < 200 && game.screen === "game"; i++) {
    const word = game.currentTarget?.word;
    if (word) type(word);
    vi.advanceTimersByTime(500);
  }
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  game.goHome();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a level", () => {
  it("drops the first word after the intro and scores it when typed", () => {
    startPlaying();
    expect(game.playerName).toBe("ANN");
    expect(game.fallingObjects).toHaveLength(1);
    const word = game.currentTarget?.word ?? "";
    type(word);
    expect(game.completedWords.map((w) => w.w)).toEqual([word]);
    expect(game.score).toBeGreaterThanOrEqual(word.length * 15);
    expect(game.fallingObjects).toHaveLength(0);
  });

  it("refuses a letter no falling word has, and counts a typo", () => {
    startPlaying();
    press("9");
    expect(game.inputValue).toBe("");
    expect(game.inputError).toBe(true);
    vi.advanceTimersByTime(200);
    expect(game.inputError).toBe(false);
    clearLevel();
    expect(game.levelUpData?.typos).toBe(1);
  });

  it("ignores held keys and shortcuts", () => {
    startPlaying();
    const first = game.currentTarget?.word[0] ?? "";
    press(first, { repeat: true });
    expect(game.inputValue).toBe("");
    press("9", { metaKey: true });
    expect(game.inputError).toBe(false);
  });

  it("switches to another falling word that starts the way you typed", () => {
    saveCustomWords([
      { w: "zebra", d: "Striped animal", l: 1 },
      { w: "xenon", d: "A gas in lamps", l: 1 },
    ]);
    // Keeps the list order, so the custom words are last; the queue is all of them on a short list.
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    startPlaying();
    vi.advanceTimersByTime(3200);
    const [first, second] = game.fallingObjects;
    expect(game.currentTarget?.id).toBe(first?.id);
    const other = second?.word ?? "";
    if (first?.word[0] !== other[0]) {
      press(other.charAt(0));
      expect(game.currentTarget?.id).toBe(second?.id);
    }
    type(other.slice(1));
    expect(game.completedWords.at(-1)?.w).toBe(other);
  });

  it("ends when every word is done, and the next one starts at level 2", () => {
    startPlaying("easy");
    clearLevel();
    expect(game.screen).toBe("levelUp");
    expect(game.levelUpData).toMatchObject({ wordsDone: 5, wordsSpawned: 5, misses: 0, isLastLevel: false });
    game.nextLevel();
    expect(game.level).toBe(2);
    expect(game.screen).toBe("levelTransition");
  });

  it("stops dropping words when the time runs out, then ends once the last one is typed", () => {
    startPlaying();
    game.setTimePerLevel(15);
    game.restart();
    vi.advanceTimersByTime(LEVEL_INTRO + 15_000);
    expect(game.timeLeft).toBe(0);
    const falling = game.fallingObjects.length;
    vi.advanceTimersByTime(20_000);
    expect(game.fallingObjects).toHaveLength(falling);
    clearLevel();
    expect(game.screen).toBe("levelUp");
  });
});

describe("the end of a game", () => {
  it("is over after too many missed words, and saves the score", () => {
    startPlaying();
    type(game.currentTarget?.word ?? "");
    const score = game.score;
    vi.advanceTimersByTime(6400);
    for (const word of game.fallingObjects) game.wordMissed(word.id);
    expect(game.screen).toBe("gameOver");
    expect(game.gameOverData).toMatchObject({
      wordsDone: 1,
      levelReached: 1,
      message: "Too many words escaped! (2/2)",
    });
    expect(getHighScores()).toMatchObject([{ n: "ANN", s: score }]);
  });

  it("still reaches the end screen when the device refuses to save, and says so", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    startPlaying();
    vi.advanceTimersByTime(3200);
    for (const word of game.fallingObjects) game.wordMissed(word.id);
    expect(game.screen).toBe("gameOver");
    expect(saveStatus.failed).toBe(true);
    full.mockRestore();
    game.restart();
    vi.advanceTimersByTime(LEVEL_INTRO + 3200);
    for (const word of game.fallingObjects) game.wordMissed(word.id);
    expect(saveStatus.failed).toBe(false);
  });

  it("wins after level 5 with one grade per level", () => {
    startPlaying("easy");
    for (let level = 1; level <= 5; level++) {
      clearLevel();
      expect(game.levelUpData?.isLastLevel).toBe(level === 5);
      if (level < 5) {
        game.nextLevel();
        vi.advanceTimersByTime(LEVEL_INTRO);
      }
    }
    game.showWinScreen();
    expect(game.screen).toBe("win");
    expect(game.winData?.words).toHaveLength(25);
    expect(game.winData?.breakdown).toMatch(/^L1: .+ L5: /);
    expect(getHighScores()).toHaveLength(1);
  });

  it("starts from zero on Try again", () => {
    startPlaying();
    type(game.currentTarget?.word ?? "");
    game.restart();
    expect([game.score, game.level, game.completedWords.length, game.livesRemaining]).toEqual([0, 1, 0, 2]);
  });

  it("cancels the level intro when you leave", () => {
    startPlaying();
    game.restart();
    game.goHome();
    vi.advanceTimersByTime(60_000);
    expect(game.screen).toBe("start");
    expect(game.fallingObjects).toHaveLength(0);
  });
});
