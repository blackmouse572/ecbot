/**
 * The queue a learn run works on, also its callback route
 * (`/api/v1/system/tasks/agent-learn`). Its own queue: a run takes a minute
 * or two and must not hold slots that live customer messages need.
 */
export const AGENT_LEARN_QUEUE = 'agent-learn';

export enum ENUM_AGENT_LEARN_PROCESS {
    RUN = 'run',
}

/** Chats read per channel when no plan seam says otherwise (paid plans). */
export const AGENT_LEARN_DEFAULT_CHATS = 50;
/** How far back chats are read. */
export const AGENT_LEARN_DAYS = 30;
/** Channels one run may learn from. */
export const AGENT_LEARN_MAX_SOURCES = 10;
/** A draft is kept this long, then the run is deleted. */
export const AGENT_LEARN_KEEP_DAYS = 7;
/** A run still RUNNING after this long died with its worker. */
export const AGENT_LEARN_STALE_MS = 15 * 60 * 1000;

/** Lines shorter than this teach nothing ("ok", "dạ", a sticker's alt text). */
export const AGENT_LEARN_MIN_LINE = 4;
/** One line is cut at this many characters. */
export const AGENT_LEARN_LINE_MAX = 1000;
/** All lines of one run, in characters (apps/ai reads at most 60,000). */
export const AGENT_LEARN_SAMPLE_MAX = 50000;

/** apps/ai's whole workflow may take this long. */
export const AGENT_LEARN_AI_TIMEOUT_MS = 4 * 60 * 1000;

/** What the greeting should do, for the write step. */
export const AGENT_LEARN_GREETING_BRIEF =
    'Greet a new customer warmly and ask how the assistant can help.';
