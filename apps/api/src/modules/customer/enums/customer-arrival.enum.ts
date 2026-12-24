/**
 * "Khách đến từ": how a customer reached a chat. Read from the platform on
 * its own; the shop sets nothing up.
 */
export enum ENUM_CUSTOMER_ARRIVAL_KIND {
    // A click-to-chat ad (Messenger, Instagram, WhatsApp).
    AD = 'AD',
    // The website widget: the page, and the site that sent the visitor.
    WEBSITE = 'WEBSITE',
    // A reply under a post the shop published through Bài đăng.
    POST = 'POST',
    // An Instagram story reply or mention.
    STORY = 'STORY',
    // An m.me / ig.me `ref` or Telegram start code, shown as typed.
    LINK = 'LINK',
    // A new chat with no other signal.
    DIRECT = 'DIRECT',
}
