/**
 * Everything the app keeps on this device goes through here. A browser can refuse to save (storage
 * full, private browsing, blocked site data). That must never stop a game, so `writeJson` returns
 * false instead of throwing, and `SaveNotice.svelte` tells the player.
 */
let failed = $state(false);

export const saveStatus = {
  get failed() {
    return failed;
  },
};

/** The saved value, or null when there's nothing saved or it can't be read. */
export function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  return attempt(() => localStorage.setItem(key, JSON.stringify(value)));
}

export function removeSaved(key: string): boolean {
  return attempt(() => localStorage.removeItem(key));
}

function attempt(save: () => void): boolean {
  try {
    save();
    failed = false;
  } catch (err) {
    console.warn("Couldn't save on this device", err);
    failed = true;
  }
  return !failed;
}
