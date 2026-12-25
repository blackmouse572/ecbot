/** A link code a channel carries (m.me / ig.me `ref`, Telegram start
 *  payload): a-z, 0-9 and "-", at most 64 characters. Khách đến từ keeps it
 *  as the label of a Link có mã arrival. */
export const REFERRAL_CODE_PATTERN = /^[a-z0-9-]{1,64}$/;

/** WhatsApp has no ref field, so a code rides in the prefilled message as
 *  "(mã <code>)". */
export const WHATSAPP_REFERRAL_CODE = /\(mã ([a-z0-9-]{1,64})\)/;
