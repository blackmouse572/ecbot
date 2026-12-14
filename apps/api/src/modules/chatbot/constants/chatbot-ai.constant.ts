// Idle limit for the reply stream from apps/ai. axios arms its `timeout` as a
// socket inactivity timer that stays on while the stream runs, so the module's
// 60s default aborted replies on a cold start or a slow tool roundtrip. apps/ai
// sends a keepalive every 15s, so this only fires on a wedged connection.
export const AI_STREAM_IDLE_TIMEOUT_MS = 2 * 60 * 1000;

/** A conversation summary is one short LLM call. */
export const CONVERSATION_MEMORY_HTTP_TIMEOUT_MS = 60 * 1000;

/** The promise check is one short LLM call after the reply is already sent.
 *  It holds the conversation's next turn, so give up quickly. */
export const PROMISE_CHECK_HTTP_TIMEOUT_MS = 10 * 1000;

// A handover brief runs in a background task: room for a slow model.
export const HANDOVER_BRIEF_HTTP_TIMEOUT_MS = 30 * 1000;
