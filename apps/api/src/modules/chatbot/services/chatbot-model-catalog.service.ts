import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { CHATBOT_MODEL_CATALOG_FILTER } from '../constants/chatbot-model-catalog.constant';
import { ChatbotModelResponseDto } from '../dtos/response/chatbot.model.response.dto';
import { IChatbotModelCatalogFilter } from '../interfaces/chatbot-model-catalog.interface';

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const TTL_MS = 60 * 60 * 1000;

interface CacheEntry {
    at: number;
    data: ChatbotModelResponseDto[];
}

/** OpenRouter's model list, filtered per picker and cached for an hour. */
@Injectable()
export class ChatbotModelCatalogService {
    private readonly cache = new Map<string, CacheEntry>();

    constructor(private readonly httpService: HttpService) {}

    async list(
        filter: IChatbotModelCatalogFilter = CHATBOT_MODEL_CATALOG_FILTER
    ): Promise<ChatbotModelResponseDto[]> {
        const key = `${filter.input}:${filter.output}:${filter.tools}`;
        const cached = this.cache.get(key);

        if (cached && Date.now() - cached.at < TTL_MS) {
            return cached.data;
        }

        try {
            const res = await firstValueFrom(
                this.httpService.get(OPENROUTER_MODELS_URL, {
                    params: {
                        ...(filter.tools && { supported_parameters: 'tools' }),
                        input_modalities: filter.input,
                        output_modalities: filter.output,
                    },
                })
            );
            const models = (res.data?.data ?? [])
                .filter((m: any) => this.fits(m, filter))
                .map((m: any) => this.map(m));
            this.cache.set(key, { at: Date.now(), data: models });
            return models;
        } catch (e) {
            if (cached) return cached.data; // serve last-good
            throw e;
        }
    }

    private fits(m: any, filter: IChatbotModelCatalogFilter): boolean {
        const a = m.architecture ?? {};
        return (
            (!filter.tools ||
                (Array.isArray(m.supported_parameters) &&
                    m.supported_parameters.includes('tools'))) &&
            (a.input_modalities ?? []).includes(filter.input) &&
            (a.output_modalities ?? []).includes(filter.output)
        );
    }

    private map(m: any): ChatbotModelResponseDto {
        return {
            id: m.id,
            name: m.name ?? m.id,
            // "~" marks OpenRouter's "latest" alias, not part of the provider.
            provider: String(m.id).replace(/^~/, '').split('/')[0],
            contextLength: m.context_length ?? null,
            description: m.description ?? undefined,
        };
    }
}
