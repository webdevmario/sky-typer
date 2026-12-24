import { STAGES } from "../data/training-lessons";
import { STAR_THRESHOLDS, IDLE_THRESHOLD_MS } from "../data/training-config";
import { at, sndType, sndErr, sndWord, sndLevelUp, todayStr, yesterdayStr } from "../utils/helpers";
import { readJson, removeSaved, writeJson } from "../utils/storage.svelte";
import type { TrainingPersistence, LessonProgress, LessonCompleteData } from "../types";

const TM_OLD_KEY = "skytyper_training";
const TM_USERS_KEY = "skytyper_training_users";

function defaultPersistence(): TrainingPersistence {
  return {
    keyStats: {},
    lessons: {},
    badges: [],
    streak: { current: 0, lastPracticeDate: "", longestStreak: 0 },
    settings: { keyboardMode: "always" },
  };
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function loadAllUsers(): Record<string, TrainingPersistence> {
  const saved = readJson(TM_USERS_KEY);
  if (!isRecord(saved)) return {};
  // Drop any user whose saved data isn't an object, and fill in what an older version didn't save.
  return Object.fromEntries(
    Object.entries(saved)
      .filter(([, user]) => isRecord(user))
      .map(([name, user]) => [name, { ...defaultPersistence(), ...(user as Partial<TrainingPersistence>) }]),
  );
}

function saveUserData(name: string, data: TrainingPersistence): boolean {
  if (!name) return false;
  return writeJson(TM_USERS_KEY, { ...loadAllUsers(), [name]: data });
}

// Migrate old single-user data to per-user schema
function migrateOldData(): void {
  const old = readJson(TM_OLD_KEY);
  if (!isRecord(old)) return;
  const done = loadAllUsers()["PLAYER"] || saveUserData("PLAYER", { ...defaultPersistence(), ...old });
  // The old copy goes only once the new one is safely saved.
  if (done) removeSaved(TM_OLD_KEY);
}

// Run migration on load
migrateOldData();

function createTrainingStore() {
  // Per-user state
  let currentUser = $state("");
  let persistence = $state<TrainingPersistence>(defaultPersistence());

  // Screen state
  let screen = $state<"userPicker" | "home" | "lesson" | "complete" | "inactive">("inactive");

  // Current lesson context
  let currentStageIndex = $state(0);
  let currentLessonIndex = $state(0);
  let exerciseIndex = $state(0);

  // Exercise state
  let prompt = $state("");
  let cursorPos = $state(0);
  let correctCount = $state(0);
  let errorCount = $state(0);
  let currentStreak = $state(0);
  let bestStreak = $state(0);
  let charResults = $state<("correct" | "error" | "pending")[]>([]);

  // Timing
  let startTime = $state(0);
  let lastKeyTime = $state(0);
  let activeTimeMs = $state(0);
  let wpm = $state(0);

  // Visual feedback
  let lastPressedKey = $state("");
  let lastPressCorrect = $state(true);
  let streakMessage = $state("");
  let streakTimeout: ReturnType<typeof setTimeout> | null = null;
  let advanceTimeout: ReturnType<typeof setTimeout> | null = null;

  function cancelAdvance(): void {
    if (advanceTimeout) clearTimeout(advanceTimeout);
    advanceTimeout = null;
  }

  // Completion data
  let completeData = $state<LessonCompleteData | null>(null);

  // Derived
  const currentStage = $derived(at(STAGES, currentStageIndex));
  const currentLesson = $derived(at(currentStage.lessons, currentLessonIndex));
  const accuracy = $derived(
    correctCount + errorCount > 0 ? Math.round((correctCount / (correctCount + errorCount)) * 100) : 100,
  );
  const nextKey = $derived(prompt.charAt(cursorPos));
  const exerciseCount = $derived(currentLesson.exercises.length);
  const isExerciseDone = $derived(cursorPos >= prompt.length && prompt.length > 0);

  const keyboardMode = $derived(persistence.settings.keyboardMode);

  // Check if a lesson is unlocked
  function isLessonUnlocked(stageIdx: number, lessonIdx: number): boolean {
    if (stageIdx === 0 && lessonIdx === 0) return true;

    // Previous lesson in same stage must be completed
    if (lessonIdx > 0) {
      const prevId = at(at(STAGES, stageIdx).lessons, lessonIdx - 1).id;
      return persistence.lessons[prevId]?.completed ?? false;
    }

    // First lesson of stage: all lessons in previous stage must be completed
    const prevStage = at(STAGES, stageIdx - 1);
    return prevStage.lessons.every((l) => persistence.lessons[l.id]?.completed ?? false);
  }

  function getLessonProgress(lessonId: string): LessonProgress | null {
    return persistence.lessons[lessonId] ?? null;
  }

  function getKeyMastery(key: string): number {
    const stat = persistence.keyStats[key];
    if (!stat || stat.hits === 0) return 0;
    const acc = stat.hits / (stat.hits + stat.misses);
    const avgMs = stat.totalTimeMs / stat.hits;
    const speedFactor = Math.min(1, 600 / Math.max(avgMs, 100));
    return Math.round(acc * 60 + speedFactor * 40);
  }

  // Actions

  function goToUserPicker(): void {
    screen = "userPicker";
  }

  function getUserNames(): string[] {
    return Object.keys(loadAllUsers());
  }

  function selectUser(name: string): void {
    currentUser = name;
    persistence = loadAllUsers()[name] ?? defaultPersistence();
    screen = "home";
  }

  function createUser(name: string): void {
    const normalized = name.trim().toUpperCase();
    if (!normalized) return;
    if (!loadAllUsers()[normalized]) saveUserData(normalized, defaultPersistence());
    selectUser(normalized);
  }

  function goToTrainingHome(): void {
    cancelAdvance();
    screen = "home";
  }

  function exitTraining(): void {
    cancelAdvance();
    screen = "inactive";
  }

  function startLesson(stageIdx: number, lessonIdx: number): void {
    cancelAdvance();
    currentStageIndex = stageIdx;
    currentLessonIndex = lessonIdx;
    exerciseIndex = 0;
    correctCount = 0;
    errorCount = 0;
    currentStreak = 0;
    bestStreak = 0;
    activeTimeMs = 0;
    wpm = 0;
    startTime = 0;
    lastKeyTime = 0;
    loadExercise();
    screen = "lesson";
  }

  function loadExercise(): void {
    prompt = at(currentLesson.exercises, exerciseIndex).join(" ");
    cursorPos = 0;
    charResults = Array(prompt.length).fill("pending");
    lastPressedKey = "";
  }

  function handleKey(e: KeyboardEvent): void {
    if (screen !== "lesson") return;
    if (isExerciseDone) return;

    if (e.key === "Escape") {
      e.preventDefault();
      goToTrainingHome();
      return;
    }

    // Ignore held-down repeats, IME composition and shortcuts (Cmd/Ctrl + key).
    // Shift and Alt stay allowed because they produce characters.
    if (e.repeat || e.isComposing || e.metaKey || e.ctrlKey) return;

    // Ignore modifier-only keys, tab, etc.
    if (e.key.length !== 1 && e.key !== " ") return;
    e.preventDefault();

    const expected = prompt.charAt(cursorPos);
    const typed = e.key;
    const now = performance.now();
    const prevKeyTime = lastKeyTime;

    // Track active time (exclude idle gaps)
    if (startTime === 0) {
      startTime = now;
      lastKeyTime = now;
    } else {
      const gap = now - lastKeyTime;
      if (gap < IDLE_THRESHOLD_MS) {
        activeTimeMs += gap;
      }
      lastKeyTime = now;
    }

    lastPressedKey = typed;

    if (typed === expected) {
      lastPressCorrect = true;
      charResults[cursorPos] = "correct";
      charResults = [...charResults];
      cursorPos++;
      correctCount++;
      currentStreak++;
      if (currentStreak > bestStreak) bestStreak = currentStreak;

      // Update per-key stats
      const keyLower = expected.toLowerCase();
      const stat = persistence.keyStats[keyLower] ?? { hits: 0, misses: 0, totalTimeMs: 0 };
      stat.hits++;
      if (prevKeyTime > 0) {
        stat.totalTimeMs += Math.min(now - prevKeyTime, IDLE_THRESHOLD_MS);
      }
      persistence.keyStats[keyLower] = stat;

      sndType();
      checkStreakMilestone();

      // Update WPM
      if (activeTimeMs > 0) {
        wpm = Math.round(correctCount / 5 / (activeTimeMs / 60000));
      }

      // Check if exercise is done
      if (cursorPos >= prompt.length) {
        sndWord();
        cancelAdvance();
        advanceTimeout = setTimeout(() => {
          advanceTimeout = null;
          advanceExercise();
        }, 600);
      }
    } else {
      lastPressCorrect = false;
      charResults[cursorPos] = "error";
      charResults = [...charResults];
      errorCount++;
      currentStreak = 0;

      // Track miss for the expected key
      const keyLower = expected.toLowerCase();
      const stat = persistence.keyStats[keyLower] ?? { hits: 0, misses: 0, totalTimeMs: 0 };
      stat.misses++;
      persistence.keyStats[keyLower] = stat;

      sndErr();

      // Reset the error state after a brief flash
      setTimeout(() => {
        if (charResults[cursorPos] === "error") {
          charResults[cursorPos] = "pending";
          charResults = [...charResults];
        }
      }, 300);
    }
  }

  function checkStreakMilestone(): void {
    const milestones = [50, 20, 10, 5];
    for (const m of milestones) {
      if (currentStreak === m) {
        streakMessage = `${m} in a row!`;
        if (streakTimeout) clearTimeout(streakTimeout);
        streakTimeout = setTimeout(() => {
          streakMessage = "";
        }, 2000);
        // Play a special streak sound (ascending tones)
        sndWord();
        break;
      }
    }
  }

  function advanceExercise(): void {
    if (exerciseIndex < exerciseCount - 1) {
      exerciseIndex++;
      loadExercise();
    } else {
      completeLesson();
    }
  }

  function completeLesson(): void {
    const lessonDef = currentLesson;
    const acc = accuracy;
    const finalWpm = wpm;
    const stars = STAR_THRESHOLDS.filter((threshold) => acc >= threshold).length;

    // Update lesson progress
    const prev = persistence.lessons[lessonDef.id];
    const isNewBest = !prev || finalWpm > prev.bestWpm;
    const recentWpm = prev?.recentWpm ? [...prev.recentWpm] : [];
    recentWpm.push(finalWpm);
    if (recentWpm.length > 5) recentWpm.shift();

    persistence.lessons[lessonDef.id] = {
      completed: true,
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, acc),
      bestWpm: Math.max(prev?.bestWpm ?? 0, finalWpm),
      stars: Math.max(prev?.stars ?? 0, stars),
      attempts: (prev?.attempts ?? 0) + 1,
      recentWpm,
    };

    // Update streak
    updateStreak();

    // Check for new badges
    const newBadges = checkBadges(acc, finalWpm);

    // Save
    persistence = { ...persistence };
    saveUserData(currentUser, persistence);

    sndLevelUp();

    completeData = {
      stageId: currentStage.id,
      lessonId: lessonDef.id,
      accuracy: acc,
      wpm: finalWpm,
      correctCount,
      errorCount,
      bestStreak,
      stars,
      newBadges,
      isNewBest,
    };
    screen = "complete";
  }

  function updateStreak(): void {
    const today = todayStr();
    const s = persistence.streak;
    if (s.lastPracticeDate === today) return; // Already practiced today

    if (s.lastPracticeDate === yesterdayStr()) {
      s.current++;
    } else {
      s.current = 1;
    }
    s.lastPracticeDate = today;
    if (s.current > s.longestStreak) s.longestStreak = s.current;
  }

  function checkBadges(acc: number, finalWpm: number): string[] {
    const earned: string[] = [];
    const has = (id: string) => persistence.badges.includes(id);

    // First Steps
    if (!has("first_steps")) {
      earned.push("first_steps");
    }

    // Home Row Hero - every stage 1 lesson at 2+ stars
    if (!has("home_row_hero")) {
      const allMastered = at(STAGES, 0).lessons.every((l) => (persistence.lessons[l.id]?.stars ?? 0) >= 2);
      if (allMastered) earned.push("home_row_hero");
    }

    // Full Keyboard - stages 1-3 completed
    if (!has("full_keyboard")) {
      const allDone = STAGES.slice(0, 3)
        .flatMap((s) => s.lessons)
        .every((l) => persistence.lessons[l.id]?.completed);
      if (allDone) earned.push("full_keyboard");
    }

    // Speed Demon
    if (!has("speed_demon") && finalWpm >= 30) {
      earned.push("speed_demon");
    }

    // Perfect Run
    if (!has("perfect_run") && acc === 100) {
      earned.push("perfect_run");
    }

    // Week Warrior
    if (!has("week_warrior") && persistence.streak.current >= 7) {
      earned.push("week_warrior");
    }

    // No Peeking
    if (!has("no_peeking") && persistence.settings.keyboardMode === "hidden") {
      earned.push("no_peeking");
    }

    // Dedicated - 10 unique lessons completed
    if (!has("ten_lessons")) {
      const completedCount = Object.values(persistence.lessons).filter((l) => l.completed).length;
      if (completedCount >= 10) earned.push("ten_lessons");
    }

    // All Stars
    if (!has("all_stars")) {
      const allPerfect = STAGES.flatMap((s) => s.lessons).every(
        (l) => (persistence.lessons[l.id]?.stars ?? 0) >= 3,
      );
      if (allPerfect) earned.push("all_stars");
    }

    for (const id of earned) {
      if (!persistence.badges.includes(id)) {
        persistence.badges.push(id);
      }
    }

    return earned;
  }

  function setKeyboardMode(mode: "always" | "hidden"): void {
    persistence.settings.keyboardMode = mode;
    persistence = { ...persistence };
    saveUserData(currentUser, persistence);
  }

  function nextLesson(): void {
    if (currentLessonIndex < currentStage.lessons.length - 1) {
      startLesson(currentStageIndex, currentLessonIndex + 1);
    } else if (currentStageIndex < STAGES.length - 1) {
      startLesson(currentStageIndex + 1, 0);
    } else {
      goToTrainingHome();
    }
  }

  function retryLesson(): void {
    startLesson(currentStageIndex, currentLessonIndex);
  }

  return {
    get screen() {
      return screen;
    },
    get currentStage() {
      return currentStage;
    },
    get currentLesson() {
      return currentLesson;
    },
    get exerciseIndex() {
      return exerciseIndex;
    },
    get exerciseCount() {
      return exerciseCount;
    },
    get prompt() {
      return prompt;
    },
    get cursorPos() {
      return cursorPos;
    },
    get charResults() {
      return charResults;
    },
    get correctCount() {
      return correctCount;
    },
    get errorCount() {
      return errorCount;
    },
    get currentStreak() {
      return currentStreak;
    },
    get bestStreak() {
      return bestStreak;
    },
    get accuracy() {
      return accuracy;
    },
    get wpm() {
      return wpm;
    },
    get nextKey() {
      return nextKey;
    },
    get isExerciseDone() {
      return isExerciseDone;
    },
    get lastPressedKey() {
      return lastPressedKey;
    },
    get lastPressCorrect() {
      return lastPressCorrect;
    },
    get streakMessage() {
      return streakMessage;
    },
    get completeData() {
      return completeData;
    },
    get keyboardMode() {
      return keyboardMode;
    },
    get currentUser() {
      return currentUser;
    },
    get persistence() {
      return persistence;
    },

    stages: STAGES,
    isLessonUnlocked,
    getLessonProgress,
    getKeyMastery,
    goToUserPicker,
    getUserNames,
    selectUser,
    createUser,
    goToTrainingHome,
    exitTraining,
    startLesson,
    handleKey,
    nextLesson,
    retryLesson,
    setKeyboardMode,
  };
}

export const training = createTrainingStore();
