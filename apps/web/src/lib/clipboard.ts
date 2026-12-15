import { getClipboardClearSeconds } from "./security";

let clipboardTimer: number | null = null;
let clipboardToken = 0;
let trackedValue: string | null = null;

function fallbackCopy(text: string): boolean {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

async function clearClipboardIfMatches(expected: string): Promise<void> {
  try {
    if (navigator.clipboard?.readText !== undefined) {
      const current = await navigator.clipboard.readText();
      if (current !== expected) return;
    }
  } catch {
    // Clipboard read permission is not always available; still clear below.
  }
  try {
    if (navigator.clipboard?.writeText !== undefined) {
      await navigator.clipboard.writeText("");
    } else {
      fallbackCopy("");
    }
  } catch {
    fallbackCopy("");
  }
}

function scheduleClipboardClear(value: string): void {
  if (clipboardTimer !== null) {
    window.clearTimeout(clipboardTimer);
    clipboardTimer = null;
  }
  const seconds = getClipboardClearSeconds();
  const token = ++clipboardToken;
  if (seconds <= 0 || value.length === 0) {
    trackedValue = null;
    return;
  }
  trackedValue = value;
  clipboardTimer = window.setTimeout(() => {
    if (token !== clipboardToken) return;
    clipboardTimer = null;
    trackedValue = null;
    void clearClipboardIfMatches(value);
  }, seconds * 1000);
}

export async function copyText(value: string): Promise<boolean> {
  let copied = false;
  if (navigator.clipboard !== undefined) {
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) copied = fallbackCopy(value);
  if (copied) scheduleClipboardClear(value);
  return copied;
}

/** Clears the clipboard if it still holds a value copied from this vault. */
export async function clearClipboardNow(): Promise<void> {
  if (clipboardTimer !== null) {
    window.clearTimeout(clipboardTimer);
    clipboardTimer = null;
  }
  clipboardToken += 1;
  const value = trackedValue;
  trackedValue = null;
  if (value !== null) {
    await clearClipboardIfMatches(value);
  }
}
