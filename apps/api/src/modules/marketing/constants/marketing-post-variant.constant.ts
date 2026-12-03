import { ENUM_MARKETING_POST_PLATFORM as P } from '../enums/marketing-post.enum';

/** How a post reads on each channel, for its AI version. */
export const MARKETING_POST_VARIANT_STYLE: Record<P, string> = {
    [P.FACEBOOK]:
        'A Facebook Page post: a short first line that makes people stop, then the details in short paragraphs or a short list, then one clear call to action. Two or three hashtags at most, at the end.',
    [P.INSTAGRAM]:
        'An Instagram caption under a photo: the first line is the hook, then two to four short lines. Three to five relevant hashtags on the last line.',
    [P.THREADS]:
        'A Threads post: conversational, like talking to a friend, under 450 characters. No hashtags, or one at most.',
    [P.TELEGRAM]:
        'A Telegram channel post: clear and scannable, short lines, the offer and how to order up front. No hashtags.',
};

export const MARKETING_POST_VARIANT_RULES = [
    'Keep every fact exactly as the shop wrote it: product names, prices, discounts, dates, gifts and how to order. Never invent one.',
    'Write plain text: no markdown, no bold or italics markers.',
    'Use emoji sparingly, two at most.',
    'No dashes used as punctuation.',
    'Reply with the post only.',
];
