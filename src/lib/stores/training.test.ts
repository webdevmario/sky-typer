import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveStatus } from "../utils/storage.svelte";
import { training } from "./training.svelte";

const USERS = "skytyper_training_users";
const NEXT_EXERCISE = 600;

function press(key: string, extra: KeyboardEventInit = {}): void {
  training.handleKey(new KeyboardEvent("keydown", { key, cancelable: true, ...extra }));
}

/**
 * Types the whole lesson, one key every `ms`, with `errors` wrong keys first. The short wait between
 * exercises counts as typing time, so 200 ms a key comes out a little under 60 words a minute.
 */
function finishLesson(ms = 200, errors = 0): void {
  for (let i = 0; i < errors; i++) press("€");
  while (training.screen === "lesson") {
    if (training.isExerciseDone) vi.advanceTimersByTime(NEXT_EXERCISE);
    else {
      vi.advanceTimersByTime(ms);
      press(training.nextKey);
    }
  }
}

const saved = (name: string) => JSON.parse(localStorage.getItem(USERS) ?? "{}")[name];

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(2026, 5, 10, 12) });
  // The clock the lessons use reads 0 only at page load, which here is right now.
  vi.advanceTimersByTime(1);
  training.createUser(" ann ");
});
afterEach(() => {
  training.exitTraining();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a lesson", () => {
  it("moves on only with the right key", () => {
    training.startLesson(0, 0);
    press("€");
    expect([training.cursorPos, training.errorCount, training.charResults[0]]).toEqual([0, 1, "error"]);
    vi.advanceTimersByTime(300);
    expect(training.charResults[0]).toBe("pending");
    press(training.nextKey);
    expect([training.cursorPos, training.correctCount]).toEqual([1, 1]);
  });

  it("ignores held keys and shortcuts, and Escape goes back", () => {
    training.startLesson(0, 0);
    press(training.nextKey, { repeat: true });
    press(training.nextKey, { metaKey: true });
    press("Shift");
    expect(training.correctCount + training.errorCount).toBe(0);
    press("Escape");
    expect(training.screen).toBe("home");
  });

  it("works out speed without counting long pauses", () => {
    training.startLesson(0, 0);
    press(training.nextKey);
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(1000);
      press(training.nextKey);
    }
    // 5 keys (one word) in 4 seconds.
    expect(training.wpm).toBe(15);
    vi.advanceTimersByTime(60_000);
    press(training.nextKey);
    expect(training.wpm).toBe(18);
  });

  it("saves stars, badges and the streak, and unlocks the next lesson", () => {
    expect(training.isLessonUnlocked(0, 1)).toBe(false);
    training.startLesson(0, 0);
    finishLesson();
    expect(training.completeData).toMatchObject({ accuracy: 100, stars: 3, wpm: 57, isNewBest: true });
    expect(training.completeData?.newBadges).toEqual(["first_steps", "speed_demon", "perfect_run"]);
    expect(training.isLessonUnlocked(0, 1)).toBe(true);
    expect(training.isLessonUnlocked(1, 0)).toBe(false);
    expect(saved("ANN").streak).toEqual({ current: 1, lastPracticeDate: "2026-06-10", longestStreak: 1 });
  });

  it("gives fewer stars for mistakes and keeps the best result", () => {
    training.startLesson(0, 0);
    finishLesson(200, 10);
    const first = training.completeData?.accuracy ?? 0;
    expect(training.completeData?.stars).toBe([70, 85, 95].filter((min) => first >= min).length);
    expect(first).toBeLessThan(95);
    training.retryLesson();
    finishLesson(2000);
    const lesson = Object.values(saved("ANN").lessons)[0];
    expect(lesson).toMatchObject({
      stars: 3,
      bestAccuracy: 100,
      bestWpm: 57,
      attempts: 2,
      recentWpm: [57, 6],
    });
  });

  it("counts practice days in a row, and starts over after a gap", () => {
    const practiceOn = (day: number) => {
      vi.setSystemTime(new Date(2026, 5, day, 12));
      training.startLesson(0, 0);
      finishLesson();
      return training.persistence.streak.current;
    };
    expect([practiceOn(10), practiceOn(11), practiceOn(11), practiceOn(12), practiceOn(14)]).toEqual([
      1, 2, 2, 3, 1,
    ]);
    expect(training.persistence.streak.longestStreak).toBe(3);
  });

  it("goes from the last lesson of a stage to the next stage", () => {
    const last = (training.stages[0]?.lessons.length ?? 0) - 1;
    training.startLesson(0, last);
    training.nextLesson();
    expect([training.currentStage.id, training.currentLesson.id]).toEqual([
      training.stages[1]?.id,
      training.stages[1]?.lessons[0]?.id,
    ]);
  });
});

describe("saved progress", () => {
  it("still finishes the lesson when the device refuses to save, and says so", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    training.startLesson(0, 0);
    finishLesson();
    expect(training.screen).toBe("complete");
    expect(saveStatus.failed).toBe(true);
  });

  it("keeps each player apart and leaves the others alone when one saves", () => {
    training.createUser("ben");
    training.setKeyboardMode("hidden");
    expect(training.getUserNames()).toEqual(["ANN", "BEN"]);
    training.selectUser("ANN");
    expect(training.keyboardMode).toBe("always");
    training.selectUser("BEN");
    expect(training.keyboardMode).toBe("hidden");
  });

  it("fills in what an older save didn't have and drops what it can't read", () => {
    localStorage.setItem(USERS, JSON.stringify({ OLD: { badges: ["first_steps"] }, BAD: 7 }));
    expect(training.getUserNames()).toEqual(["OLD"]);
    training.selectUser("OLD");
    expect(training.persistence.badges).toEqual(["first_steps"]);
    expect(training.persistence.streak.current).toBe(0);
  });

  describe("from before there were players", () => {
    const OLD = "skytyper_training";
    const load = async () => {
      vi.resetModules();
      return (await import("./training.svelte")).training;
    };

    it("moves to PLAYER once", async () => {
      localStorage.setItem(OLD, JSON.stringify({ badges: ["first_steps"] }));
      const fresh = await load();
      expect(fresh.getUserNames()).toContain("PLAYER");
      expect(saved("PLAYER").badges).toEqual(["first_steps"]);
      expect(localStorage.getItem(OLD)).toBeNull();
    });

    it("keeps the old copy when the new one can't be saved", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      localStorage.setItem(OLD, JSON.stringify({ badges: ["first_steps"] }));
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });
      await load();
      expect(localStorage.getItem(OLD)).not.toBeNull();
    });
  });
});
