/** Where one marketing message to a customer stands (#505). */
export enum ENUM_MARKETING_MESSAGE_STATUS {
    QUEUED = 'QUEUED',
    SENT = 'SENT',
    FAILED = 'FAILED',
    SKIPPED = 'SKIPPED',
}

/** Why an offer to a customer was not sent. */
export enum ENUM_MARKETING_SKIP_REASON {
    /** No channel the customer wrote on can carry offers. */
    NO_CHANNEL = 'NO_CHANNEL',
    /** Every channel's free window has closed ("quá 24 giờ"). */
    WINDOW_CLOSED = 'WINDOW_CLOSED',
    /** The customer opted out between planning and sending. */
    OPTED_OUT = 'OPTED_OUT',
    /** Paused between planning and sending ("Tạm hoãn"), still in force. */
    PAUSED = 'PAUSED',
    /** Flagged "Khó chịu" between planning and sending. */
    HOSTILE = 'HOSTILE',
    /** The shop turned the AUTO send off ("Tắt tự gửi") while it was queued. */
    SEND_OFF = 'SEND_OFF',
    /** The platform blocked the page from sending, so the rest of the send stopped. */
    ACCOUNT_BLOCKED = 'ACCOUNT_BLOCKED',
    /** Paced past the shop's closing hour that day, so it was not sent. */
    SEND_HOURS_ENDED = 'SEND_HOURS_ENDED',
    /**
     * "Đã có ưu đãi khác trong ngày": another send planned an offer for them
     * the same day at the same moment. Not retried (one offer a day).
     */
    OFFERED_TODAY = 'OFFERED_TODAY',
    /**
     * A follow-up or the bot's nudge went to the customer in the last
     * 20 hours, so the offer is not sent on top of it.
     */
    CONTACTED_TODAY = 'CONTACTED_TODAY',
}

/** Chỉ gửi 1 lần, or Tự gửi mỗi ngày to customers who newly match (#506). */
export enum ENUM_MARKETING_SEND_MODE {
    ONCE = 'ONCE',
    AUTO = 'AUTO',
}

/** How a customer who replied to an offer stands now, as Đã gửi shows it. */
export enum ENUM_MARKETING_REPLY_STATUS {
    /** Ordered within 7 days of the offer. */
    ORDERED = 'ORDERED',
    /** Opted out after the offer. */
    STOPPED = 'STOPPED',
    /** The conversation is handed to staff ("Chờ bạn"). */
    WAITING = 'WAITING',
    /** The bot is answering. */
    BOT = 'BOT',
}

export enum ENUM_MARKETING_SEND_PROCESS {
    DELIVER = 'deliver',
}
