import {
    MARKETING_DRAFT_LANGUAGE_NAME,
    MARKETING_DRAFT_REWRITE,
    MARKETING_DRAFT_TONE,
} from '../constants/marketing-draft.constant';
import { MARKETING_POST_PLATFORM_LIMIT } from '../constants/marketing-post.constant';
import {
    MARKETING_POST_VARIANT_RULES,
    MARKETING_POST_VARIANT_STYLE,
} from '../constants/marketing-post-variant.constant';
import {
    ENUM_MARKETING_DRAFT_REWRITE,
    ENUM_MARKETING_DRAFT_TONE,
} from '../enums/marketing-draft.enum';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';
import { IMarketingPostVariantInput } from '../interfaces/marketing-post.interface';

/** The instructions and state apps/ai writes one channel's version from. */
export function marketingPostVariantPrompt(
    shopName: string,
    platform: ENUM_MARKETING_POST_PLATFORM,
    input: IMarketingPostVariantInput
): { instructions: string; state: string } {
    const language = MARKETING_DRAFT_LANGUAGE_NAME[input.language ?? 'vi'];
    const current = input.previous?.trim();
    const lines = [
        `Rewrite a shop's social media post for one channel, in ${language}.`,
        MARKETING_POST_VARIANT_STYLE[platform],
        `Stay under ${MARKETING_POST_PLATFORM_LIMIT[platform].maxText} characters.`,
        ...(current
            ? [
                  MARKETING_DRAFT_REWRITE[
                      input.rewrite ?? ENUM_MARKETING_DRAFT_REWRITE.DIFFERENT
                  ].replace('{current}', current),
              ]
            : []),
        MARKETING_DRAFT_TONE[input.tone ?? ENUM_MARKETING_DRAFT_TONE.FRIENDLY],
        ...MARKETING_POST_VARIANT_RULES,
    ];
    return {
        instructions: lines.join('\n'),
        state: `Shop: ${shopName}\nPost: ${input.text.trim()}`,
    };
}
