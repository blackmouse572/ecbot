import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AIReplyChannel } from '@app/modules/chatbot/services/chatbot-ai.service';
import { PLATFORM_SLUG_TO_TYPE } from '../constants/platform-slug.constant';
import { ReplyShape } from '../interfaces/message-model';

/** What apps/ai is told about the channel a reply goes out on. */
export function replyChannel(
    type: ENUM_ACCOUNT_TYPE,
    reply: ReplyShape
): AIReplyChannel {
    const name =
        Object.keys(PLATFORM_SLUG_TO_TYPE).find(
            slug => PLATFORM_SLUG_TO_TYPE[slug] === type
        ) ?? type.toLowerCase();
    return {
        name,
        audience: reply.audience,
        max_chars: reply.maxChars,
        max_parts: reply.chainedParts ?? null,
    };
}
