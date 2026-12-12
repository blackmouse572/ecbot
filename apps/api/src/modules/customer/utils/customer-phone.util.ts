/**
 * The phone number a customer typed in one message, read as the message
 * arrives so a number given early in a long chat is not missed (the
 * classifier only reads the newest messages).
 *
 * Only Vietnamese numbers count: a mobile (0 then 3, 5, 7, 8 or 9 and eight
 * more digits) or a landline (02 and nine more digits), written with 0, 84
 * or +84 in front. Digit groups may be split by one space, dot or dash.
 * Anything else (an order code, a price, a bank account, a foreign number)
 * is left to the classifier.
 */

// A run of digits, split by single spaces, dots or dashes, with no digit
// right before or after it, so a piece of a longer number never matches.
const NUMBER = /(?<![\d+])\+?\d+(?:[ .-]\d+)*(?!\d)/g;

const VIETNAMESE_PHONE = /^(?:\+84|84|0)(?:[35789]\d{8}|2\d{9})$/;

/**
 * The number in its 0 form (+84 901 234 567 is 0901234567, the way the
 * order import writes it), or null when the message has none or names two
 * different numbers, since it is unclear which one is the customer's. The
 * same number written two ways counts once.
 */
export function phoneInMessage(text: string | null | undefined): string | null {
    const found = new Set<string>();

    for (const match of (text ?? '').matchAll(NUMBER)) {
        const typed = match[0];

        const digits =
            (typed.startsWith('+') ? '+' : '') + typed.replace(/\D/g, '');

        if (VIETNAMESE_PHONE.test(digits)) {
            found.add(digits.replace(/^\+?84/, '0'));
        }
    }

    return found.size === 1 ? [...found][0] : null;
}
