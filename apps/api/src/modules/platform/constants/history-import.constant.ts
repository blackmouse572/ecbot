/**
 * The queue a channel's import runs on, also its callback route
 * (`/api/v1/system/tasks/history-import`). Its own queue, with a low dispatch
 * cap, so an import never competes with live customer messages on
 * `inbound-event`.
 */
export const HISTORY_IMPORT_QUEUE = 'history-import';

export enum ENUM_HISTORY_IMPORT_PROCESS {
    /** One chunk of a channel's old-message import (AccountHistoryImport). */
    RUN_CHUNK = 'run-chunk',
}

/** How far back a shop may import, in days. */
export const HISTORY_IMPORT_DAY_OPTIONS = [30, 90, 180] as const;

/** Conversation-list pages (25 each) one import reads: 10,000 conversations. */
export const HISTORY_IMPORT_MAX_CONVERSATION_PAGES = 400;

/** Conversations one Cloud Task imports before it hands on to the next. */
export const HISTORY_IMPORT_CHUNK_SIZE = 10;

/** While the channel waits for an agent, look again this often... */
export const HISTORY_IMPORT_WAIT_POLL_MS = 60 * 1000;
/** ...for the first hour, then this often... */
export const HISTORY_IMPORT_WAIT_SLOW_POLL_MS = 15 * 60 * 1000;
export const HISTORY_IMPORT_WAIT_FAST_FOR_MS = 60 * 60 * 1000;
/** ...and stop looking after three days: the import stays waiting. */
export const HISTORY_IMPORT_WAIT_GIVE_UP_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * While another channel of the workspace is importing, look again this often.
 * A queued import never gives up: it starts when the one ahead of it ends.
 */
export const HISTORY_IMPORT_QUEUED_POLL_MS = 2 * 60 * 1000;

/** When the platform says slow down, try again after this long. */
export const HISTORY_IMPORT_RATE_LIMIT_DELAY_MS = 15 * 60 * 1000;
/** After an unexpected error, try again after this long... */
export const HISTORY_IMPORT_RETRY_DELAY_MS = 60 * 1000;
/** ...and stop after this many failed tasks in a row. */
export const HISTORY_IMPORT_MAX_FAILURES = 5;

/**
 * Graph API error codes that mean "too many calls": app, user, page and
 * Messenger rate limits. The import pauses on these instead of failing.
 */
export const GRAPH_RATE_LIMIT_ERROR_CODES = new Set([4, 17, 32, 613, 80006]);
