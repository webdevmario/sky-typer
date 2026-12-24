import { readJson, removeSaved, writeJson } from "./storage.svelte";
import type { Grade, HighScore, CustomWord } from "../types";

/** The item at `index`, for lists where a missing item can only be a bug. */
export function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError(`No item at ${index}, the list has ${items.length}`);
  return item;
}

/** Fisher-Yates shuffle (in-place). */
export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [at(arr, j), at(arr, i)];
  }
  return arr;
}

/** Pick a random item from an array. */
export function pickRandom<T>(arr: T[]): T {
  return at(arr, Math.floor(Math.random() * arr.length));
}

// ── Scoring ──────────────────────────────────────────

export function calcPoints(word: string, level: number): number {
  const len = word.length;
  const multiplier = len >= 10 ? 3 : len >= 7 ? 2 : 1;
  return len * 15 * multiplier * level;
}

export function calcSpeedBonus(word: string, ms: number): number {
  const cps = (word.length / ms) * 1000;
  if (cps >= 5) return Math.round(word.length * 20);
  if (cps >= 3) return Math.round(word.length * 12);
  if (cps >= 2) return Math.round(word.length * 6);
  if (cps >= 1) return Math.round(word.length * 2);
  return 0;
}

// ── Grading ──────────────────────────────────────────

interface GradeDef extends Omit<Grade, "score"> {
  /** Lowest level score that earns it. */
  min: number;
  /** Lowest average of level grades that earns it for the whole game. */
  overallMin: number;
  /** What one level with this grade counts for in that average. */
  worth: number;
  requiresPerfect?: boolean;
}

const LOWEST_GRADE: GradeDef = {
  min: 0,
  overallMin: 0,
  worth: 40,
  letter: "C",
  cls: "grade-c",
  msg: "Nice try, practice more!",
  emoji: "💡",
};

// prettier-ignore
/** Best first. */
const GRADES: GradeDef[] = [
  { min: 95, overallMin: 96, worth: 100, letter: "A+", cls: "grade-ap", msg: "Absolutely perfect! 🌟", emoji: "🤩", requiresPerfect: true },
  { min: 88, overallMin: 88, worth: 92, letter: "A", cls: "grade-a", msg: "Outstanding work!", emoji: "🎯" },
  { min: 78, overallMin: 78, worth: 82, letter: "A-", cls: "grade-am", msg: "Excellent job!", emoji: "💪" },
  { min: 65, overallMin: 65, worth: 72, letter: "B+", cls: "grade-bp", msg: "Really great effort!", emoji: "👏" },
  { min: 50, overallMin: 50, worth: 58, letter: "B", cls: "grade-b", msg: "Good job, keep going!", emoji: "👍" },
  LOWEST_GRADE,
];

function toGrade({ letter, cls, msg, emoji }: GradeDef, score: number): Grade {
  return { letter, cls, msg, emoji, score };
}

export function calcGrade(
  done: number,
  total: number,
  misses: number,
  maxMiss: number,
  avgSpd: number,
  typos: number,
): Grade {
  const comp = total > 0 ? done / total : 0;
  const missPen = maxMiss > 0 ? 1 - misses / maxMiss : 1;
  const spdF = Math.min(avgSpd / 80, 1);
  const typoPen = Math.max(0, 1 - typos * 0.08);
  const score = comp * 40 + missPen * 25 + spdF * 15 + typoPen * 20;
  const perfect = typos === 0 && misses === 0;
  const grade = GRADES.find((g) => score >= g.min && (perfect || !g.requiresPerfect));
  return toGrade(grade ?? LOWEST_GRADE, score);
}

export function calcOverallGrade(lvlGrades: Grade[]): Grade {
  const worths = lvlGrades.map((g) => GRADES.find((def) => def.letter === g.letter)?.worth ?? 58);
  const avg = worths.reduce((a, b) => a + b, 0) / worths.length;
  return toGrade(GRADES.find((g) => avg >= g.overallMin) ?? LOWEST_GRADE, avg);
}

// ── Audio ────────────────────────────────────────────

let actx: AudioContext | null = null;

/** The shared audio context, awake. Browsers keep it asleep until the player presses something. */
function audio(): AudioContext {
  actx ??= new AudioContext();
  if (actx.state === "suspended") {
    // Still asleep means this sound is skipped; the next key press tries again.
    actx.resume().catch(() => undefined);
  }
  return actx;
}

/** One note, `delay` seconds from now. */
function tone(freq: number, delay: number, type: OscillatorType, vol: number, dur: number): void {
  const ctx = audio();
  const time = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.connect(g);
  g.connect(ctx.destination);
  o.type = type;
  o.frequency.setValueAtTime(freq, time);
  g.gain.setValueAtTime(vol, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + dur);
  o.start(time);
  o.stop(time + dur);
}

export function sndType(): void {
  tone(500 + Math.random() * 500, 0, "sine", 0.07, 0.08);
}
export function sndWord(): void {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, "sine", 0.1, 0.25));
}
export function sndMiss(): void {
  tone(200, 0, "sawtooth", 0.06, 0.3);
}
export function sndErr(): void {
  tone(150, 0, "square", 0.08, 0.12);
  tone(120, 0.06, "square", 0.06, 0.12);
}
export function sndGameOver(): void {
  [400, 350, 300, 200].forEach((f, i) => tone(f, i * 0.15, "sawtooth", 0.07, 0.3));
}
export function sndLevelUp(): void {
  [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, "sine", 0.1, 0.35));
}

// ── Local Storage ────────────────────────────────────

const HS_KEY = "skytyper_hs";
const CW_KEY = "skytyper_cw";

// Saved data can be missing, corrupt or from an older version: keep only well-formed entries.
function readList(key: string): unknown[] {
  const saved = readJson(key);
  return Array.isArray(saved) ? saved : [];
}

function isHighScore(x: unknown): x is HighScore {
  const h = x as HighScore;
  return (
    typeof h === "object" &&
    h !== null &&
    typeof h.n === "string" &&
    typeof h.s === "number" &&
    Number.isFinite(h.s) &&
    typeof h.t === "string" &&
    typeof h.d === "number"
  );
}

function isCustomWord(x: unknown): x is CustomWord {
  const c = x as CustomWord;
  return (
    typeof c === "object" &&
    c !== null &&
    typeof c.w === "string" &&
    c.w.length > 0 &&
    typeof c.d === "string" &&
    typeof c.l === "number"
  );
}

export function getHighScores(): HighScore[] {
  const seen = new Set<number>();
  // Entries are keyed by date in the list, so drop any duplicate dates.
  return readList(HS_KEY)
    .filter(isHighScore)
    .filter((h) => !seen.has(h.d) && seen.add(h.d));
}

export function saveHighScore(name: string, score: number, tag: string): void {
  const hs = getHighScores();
  hs.push({ n: name, s: score, t: tag, d: Date.now() });
  hs.sort((a, b) => b.s - a.s);
  writeJson(HS_KEY, hs.slice(0, 10));
}

export function clearHighScores(): void {
  removeSaved(HS_KEY);
}

export function updateHighScoreName(index: number, newName: string): void {
  const hs = getHighScores();
  const entry = hs[index];
  if (!entry) return;
  entry.n = newName;
  writeJson(HS_KEY, hs);
}

export function getCustomWords(): CustomWord[] {
  return readList(CW_KEY).filter(isCustomWord);
}

/** False when this device refused to save it. */
export function saveCustomWords(list: CustomWord[]): boolean {
  return writeJson(CW_KEY, list);
}

// ── Date helpers ────────────────────────────────────

// Local calendar day as YYYY-MM-DD. (toISOString would give the UTC day, which breaks
// practice streaks in the evening for anyone west of UTC.)
function localDayStr(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function todayStr(): string {
  return localDayStr(new Date());
}

export function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDayStr(d);
}

export function wordLevel(w: string): number {
  const l = w.length;
  if (l <= 5) return 1;
  if (l <= 6) return 2;
  if (l <= 7) return 3;
  if (l <= 9) return 4;
  return 5;
}
