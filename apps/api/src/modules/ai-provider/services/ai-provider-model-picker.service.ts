import { Injectable } from '@nestjs/common';
import {
    AI_PROVIDER_MODEL_PREFERENCES,
    AI_PROVIDER_NON_CHAT_MODEL,
} from '../constants/ai-provider.constant';
import { ENUM_AI_PROVIDER_KIND } from '../enums/ai-provider.enum';
import { IAiProviderModelChoice } from '../interfaces/ai-provider.interface';

/**
 * Picks a new provider's default models from its live model list, so the
 * defaults follow each provider's newest models without a code change.
 */
@Injectable()
export class AiProviderModelPickerService {
    /** Null when the provider keeps built-in defaults (OpenRouter) or lists no chat model. */
    pick(
        kind: ENUM_AI_PROVIDER_KIND,
        models: string[]
    ): IAiProviderModelChoice | null {
        const preferences = AI_PROVIDER_MODEL_PREFERENCES[kind];

        const chatModels = models.filter(
            model => !AI_PROVIDER_NON_CHAT_MODEL.test(model)
        );

        if (!preferences || chatModels.length === 0) {
            return null;
        }

        const chat = this.first(chatModels, preferences.chat) ?? chatModels[0];
        const helper = this.first(chatModels, preferences.helper) ?? chat;

        const vision =
            this.first(chatModels, preferences.vision) ??
            (preferences.allSeePhotos ? helper : undefined);

        return { chat, helper, ...(vision && { vision }) };
    }

    private first(models: string[], patterns: RegExp[]): string | undefined {
        for (const pattern of patterns) {
            const match = models.find(model => pattern.test(model));

            if (match) {
                return match;
            }
        }

        return undefined;
    }
}
