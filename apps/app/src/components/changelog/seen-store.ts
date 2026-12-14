import { CHANGELOG_STORAGE_PREFIX } from "./constants";

const listeners = new Set<() => void>();

// Storage can be blocked (private windows, strict settings); nothing is then
// remembered and the dialog only opens from the Help menu.
export const readSeen = (userId: string): string | null => {
  try {
    return localStorage.getItem(`${CHANGELOG_STORAGE_PREFIX}.${userId}`);
  } catch {
    return null;
  }
};

export const writeSeen = (userId: string, date: string) => {
  try {
    localStorage.setItem(`${CHANGELOG_STORAGE_PREFIX}.${userId}`, date);
  } catch {
    // ignored, see above
  }
  listeners.forEach((listener) => listener());
};

export const subscribeSeen = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
