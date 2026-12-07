import { atom } from "jotai";

/** How long a restorable delete waits for Hoàn tác before it is sent. */
export const UNDO_DELETE_MS = 10_000;

/** Ids deleted on screen whose delete has not been undone or failed. */
export const pendingDeletesAtom = atom<ReadonlySet<string>>(new Set<string>());
