const AUTO_LOCK_KEY = "toasty.autoLockMinutes";
const CLIPBOARD_KEY = "toasty.clipboardClearSeconds";
const CHANGE_EVENT = "toasty-security-settings";

export const DEFAULT_AUTO_LOCK_MINUTES = 15;
export const DEFAULT_CLIPBOARD_CLEAR_SECONDS = 30;

function readNumber(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
  } catch {
    return fallback;
  }
}

function writeNumber(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    return;
  }
}

export function getAutoLockMinutes(): number {
  return readNumber(AUTO_LOCK_KEY, DEFAULT_AUTO_LOCK_MINUTES, 1, 480);
}

export function setAutoLockMinutes(minutes: number): void {
  writeNumber(AUTO_LOCK_KEY, Math.min(480, Math.max(1, Math.round(minutes))));
}

export function getClipboardClearSeconds(): number {
  return readNumber(CLIPBOARD_KEY, DEFAULT_CLIPBOARD_CLEAR_SECONDS, 0, 300);
}

export function setClipboardClearSeconds(seconds: number): void {
  writeNumber(CLIPBOARD_KEY, Math.min(300, Math.max(0, Math.round(seconds))));
}

export function onSecuritySettingsChange(listener: () => void): () => void {
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === AUTO_LOCK_KEY || event.key === CLIPBOARD_KEY) {
      listener();
    }
  };
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
