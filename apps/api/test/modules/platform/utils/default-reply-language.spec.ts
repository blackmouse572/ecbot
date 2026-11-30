import { ENUM_CHATBOT_LANGUAGE } from '../../../../src/modules/chatbot/enums/chatbot.enum';
import { optOutReplyText } from '../../../../src/modules/customer/utils/customer-marketing-opt-out.util';
import { fallbackReplyText } from '../../../../src/modules/platform/utils/fallback-reply.util';
import { handoffReplyText } from '../../../../src/modules/platform/utils/handoff-reply.util';
import { widgetWelcomeText } from '../../../../src/modules/platform/utils/widget-welcome.util';

// Southeast Asian markets an owner can pick as the agent's language: each
// built-in reply has its own copy, so a customer there never gets English or
// Vietnamese by default (#657).
const MARKET_LANGUAGES = ['ms', 'id', 'km'];

const DEFAULT_REPLIES: Record<
    string,
    (chatbot: { primaryLanguage: string }) => string
> = {
    fallback: fallbackReplyText,
    handoff: handoffReplyText,
    'widget welcome': widgetWelcomeText,
    'marketing opt-out': optOutReplyText,
};

describe('default replies for Southeast Asian languages', () => {
    it.each(MARKET_LANGUAGES)('accepts %s as an agent language', code => {
        expect(Object.values(ENUM_CHATBOT_LANGUAGE)).toContain(code);
    });

    describe.each(Object.entries(DEFAULT_REPLIES))('%s', (_, replyText) => {
        const english = replyText({ primaryLanguage: 'en' });
        const vietnamese = replyText({ primaryLanguage: 'vi' });

        it.each(MARKET_LANGUAGES)('has its own %s copy', code => {
            const text = replyText({ primaryLanguage: code });
            expect(text).toBeTruthy();
            expect(text).not.toBe(english);
            expect(text).not.toBe(vietnamese);
        });
    });
});
