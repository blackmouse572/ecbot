/**
 * What this browser already heard about push: "asked" once (never ask again),
 * or "off" because the user switched it off (never turn it back on for them).
 */
export type PushChoice = "asked" | "off";

const KEY = "ecbot.push.ask";

// Storage can be blocked; the browser's own permission still stops most
// repeats then.
export function readPushChoice(): PushChoice | null {
  try {
    return localStorage.getItem(KEY) as PushChoice | null;
  } catch {
    return null;
  }
}

export function writePushChoice(choice: PushChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // ignored, see above
  }
}
