/** One step a Tạo tuỳ chỉnh send takes each customer through (#506). */
export enum ENUM_MARKETING_STEP_TYPE {
    /** Chờ: waits a number of hours before the next step. */
    WAIT = 'WAIT',
    /** Gửi tin: sends one of the send's messages (0 = Tin 1). */
    SEND = 'SEND',
    /** Nếu khách đã trả lời: goes down `yes` or `no`. */
    IF_REPLIED = 'IF_REPLIED',
    /** Gắn nhãn: puts a customer tag on the customer. */
    TAG = 'TAG',
    /** Chuyển cho nhân viên: hands the conversation to staff. */
    HANDOVER = 'HANDOVER',
}

/** Where one customer stands in a send's steps. */
export enum ENUM_MARKETING_JOURNEY_STATUS {
    RUNNING = 'RUNNING',
    /** Went through every step. */
    DONE = 'DONE',
    /** Left early, see the stop reason. */
    STOPPED = 'STOPPED',
}

/** Why a customer left a send's steps early ("Dừng gửi cho khách khi"). */
export enum ENUM_MARKETING_JOURNEY_STOP {
    /** Sent the stop keyword (always on). */
    OPTED_OUT = 'OPTED_OUT',
    /** Ordered after the steps started. */
    ORDERED = 'ORDERED',
    /** Answered a message the steps sent. */
    REPLIED = 'REPLIED',
    /** The shop turned the AUTO send off. */
    TURNED_OFF = 'TURNED_OFF',
    /** One of its messages did not reach the customer, so none follow. */
    NOT_SENT = 'NOT_SENT',
}
