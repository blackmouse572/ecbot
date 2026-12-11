/** Why a message we start may not go to a customer (customerMessageBlock). */
export enum ENUM_CUSTOMER_MESSAGE_BLOCK {
    /** Đã dừng: said "dừng", or an operator stopped them. */
    STOPPED = 'STOPPED',
    /** Khó chịu. */
    HOSTILE = 'HOSTILE',
    /** Tạm ngưng until a date that has not passed. Offers only. */
    PAUSED = 'PAUSED',
}
