import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calcGrade,
  calcOverallGrade,
  calcPoints,
  calcSpeedBonus,
  getCustomWords,
  getHighScores,
  saveHighScore,
  shuffle,
  todayStr,
  updateHighScoreName,
  wordLevel,
  yesterdayStr,
} from "./helpers";

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe("scoring", () => {
  it("pays more for longer words and later levels", () => {
    expect(calcPoints("star", 1)).toBe(60);
    expect(calcPoints("thunder", 2)).toBe(420);
    expect(calcPoints("atmosphere", 5)).toBe(2250);
  });

  it("gives a speed bonus from one letter a second up", () => {
    expect(calcSpeedBonus("comet", 1000)).toBe(100);
    expect(calcSpeedBonus("comet", 1500)).toBe(60);
    expect(calcSpeedBonus("comet", 2500)).toBe(30);
    expect(calcSpeedBonus("comet", 5000)).toBe(10);
    expect(calcSpeedBonus("comet", 5001)).toBe(0);
    // Exactly three letters a second.
    expect(calcSpeedBonus("planet", 2000)).toBe(72);
  });
});

describe("grades", () => {
  it("gives A+ only for a run with no typos and no misses", () => {
    expect(calcGrade(10, 10, 0, 3, 80, 0)).toMatchObject({ letter: "A+", score: 100 });
    // 98.4 points, but one typo.
    expect(calcGrade(10, 10, 0, 3, 80, 1).letter).toBe("A");
  });

  it("drops with missed words and never goes below C", () => {
    expect(calcGrade(6, 7, 1, 3, 30, 1).letter).toBe("B+");
    expect(calcGrade(0, 3, 3, 3, 0, 20).letter).toBe("C");
    expect(calcGrade(0, 0, 4, 3, 0, 20).letter).toBe("C");
  });

  it("averages the levels for the whole game", () => {
    const grade = (letter: string) => ({ letter, cls: "", msg: "", emoji: "" });
    const overall = (...letters: string[]) => calcOverallGrade(letters.map(grade)).letter;
    expect(overall("A+", "A+", "A+", "A+", "A+")).toBe("A+");
    expect(overall("A+", "A", "A", "A", "A")).toBe("A");
    expect(overall("A", "A-", "B+", "A-", "A-")).toBe("A-");
    expect(overall("C", "B", "B", "B", "B")).toBe("B");
    // 65 on average, the lowest that earns a B+.
    expect(overall("B", "B+")).toBe("B+");
    expect(overall("C", "C", "C", "C", "C")).toBe("C");
  });
});

describe("words", () => {
  it("puts a custom word in the level its length fits", () => {
    expect(
      ["moon", "comet", "planet", "thunder", "asteroid", "telescope", "atmosphere"].map(wordLevel),
    ).toEqual([1, 1, 2, 3, 4, 4, 5]);
  });

  it("shuffles without losing anything", () => {
    const list = Array.from({ length: 50 }, (_, i) => i);
    expect(shuffle([...list]).toSorted((a, b) => a - b)).toEqual(list);
  });
});

describe("dates", () => {
  it("uses the local day, not the UTC one", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 1, 23, 30));
    expect(todayStr()).toBe("2026-03-01");
    expect(yesterdayStr()).toBe("2026-02-28");
    vi.setSystemTime(new Date(2026, 2, 1, 0, 30));
    expect(todayStr()).toBe("2026-03-01");
  });
});

describe("saved scores and words", () => {
  it("keeps the ten best, best first", () => {
    vi.useFakeTimers();
    for (let i = 1; i <= 12; i++) {
      vi.setSystemTime(i * 1000);
      saveHighScore("ANN", i * 10, "A - Star Cadet");
    }
    expect(getHighScores().map((h) => h.s)).toEqual([120, 110, 100, 90, 80, 70, 60, 50, 40, 30]);
  });

  it("renames one score and ignores a row that isn't there", () => {
    saveHighScore("ANN", 10, "C");
    updateHighScoreName(0, "BEN");
    updateHighScoreName(5, "CAL");
    expect(getHighScores().map((h) => h.n)).toEqual(["BEN"]);
  });

  it("skips saved entries it can't use", () => {
    const good = { n: "ANN", s: 10, t: "C", d: 1 };
    localStorage.setItem("skytyper_hs", JSON.stringify([good, { ...good }, null, { n: "BEN" }]));
    expect(getHighScores()).toEqual([good]);
    localStorage.setItem("skytyper_cw", JSON.stringify([{ w: "comet", d: "Ice ball", l: 1 }, { w: "" }]));
    expect(getCustomWords()).toEqual([{ w: "comet", d: "Ice ball", l: 1 }]);
    localStorage.setItem("skytyper_cw", "{not json");
    expect(getCustomWords()).toEqual([]);
  });
});
