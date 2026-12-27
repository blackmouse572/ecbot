import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable } from '@nestjs/common';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import {
    AI_PROVIDER_TEST_MAX_MODELS,
    AI_PROVIDER_TEST_TIMEOUT_MS,
} from '../constants/ai-provider.constant';
import { ENUM_AI_PROVIDER_KIND } from '../enums/ai-provider.enum';
import { ENUM_AI_PROVIDER_STATUS_CODE_ERROR } from '../enums/ai-provider.status-code.enum';
import {
    IAiProviderCredentials,
    IAiProviderModelListRequest,
} from '../interfaces/ai-provider.interface';

/**
 * Talks to an AI provider before it is saved: listing its models proves the
 * key, account and region work, costs nothing (no tokens), and feeds the
 * default model picks.
 */
@Injectable()
export class AiProviderClientService {
    constructor(private readonly httpService: HttpService) {}

    async listModels(credentials: IAiProviderCredentials): Promise<string[]> {
        if (credentials.kind === ENUM_AI_PROVIDER_KIND.OPENROUTER) {
            // OpenRouter's model list is public, so check the key on its own.
            await this.get(credentials, {
                url: 'https://openrouter.ai/api/v1/key',
                headers: this.bearer(credentials.apiKey),
                read: () => [],
            });
        }

        const models = await this.get(credentials, this.request(credentials));

        if (models.length === 0) {
            throw this.error(
                ENUM_AI_PROVIDER_STATUS_CODE_ERROR.NO_MODELS,
                'aiProvider.error.noModels'
            );
        }

        return models.slice(0, AI_PROVIDER_TEST_MAX_MODELS);
    }

    private request(
        credentials: IAiProviderCredentials
    ): IAiProviderModelListRequest {
        const ids = (body: any): string[] =>
            (body?.data ?? []).map((model: { id: string }) => model.id);

        switch (credentials.kind) {
            case ENUM_AI_PROVIDER_KIND.ANTHROPIC:
                return {
                    url: 'https://api.anthropic.com/v1/models',
                    headers: {
                        'x-api-key': credentials.apiKey!,
                        'anthropic-version': '2023-06-01',
                    },
                    params: { limit: 100 },
                    read: ids,
                };
            case ENUM_AI_PROVIDER_KIND.OPENAI:
                return {
                    url: 'https://api.openai.com/v1/models',
                    headers: this.bearer(credentials.apiKey),
                    read: body =>
                        [...(body?.data ?? [])]
                            .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
                            .map(model => model.id),
                };
            case ENUM_AI_PROVIDER_KIND.GOOGLE:
                return {
                    url: 'https://generativelanguage.googleapis.com/v1beta/models',
                    headers: { 'x-goog-api-key': credentials.apiKey! },
                    params: { pageSize: 1000 },
                    read: body =>
                        (body?.models ?? [])
                            .filter((model: any) =>
                                (
                                    model.supportedGenerationMethods ?? []
                                ).includes('generateContent')
                            )
                            .map((model: { name: string }) =>
                                model.name.replace(/^models\//, '')
                            ),
                };
            case ENUM_AI_PROVIDER_KIND.WORKERS_AI:
                return {
                    url: `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/ai/models/search`,
                    headers: this.bearer(credentials.apiKey),
                    params: { task: 'Text Generation', per_page: 100 },
                    read: body =>
                        (body?.result ?? []).map(
                            (model: { name: string }) => model.name
                        ),
                };
            case ENUM_AI_PROVIDER_KIND.BEDROCK:
                // bedrock-runtime has no model list; bedrock-mantle does, same key.
                return {
                    url: `https://bedrock-mantle.${credentials.region}.api.aws/v1/models`,
                    headers: this.bearer(credentials.apiKey),
                    read: ids,
                };
            case ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE:
                return {
                    url: `${credentials.baseUrl!.replace(/\/+$/, '')}/models`,
                    headers: this.bearer(credentials.apiKey),
                    read: ids,
                };
            case ENUM_AI_PROVIDER_KIND.OPENROUTER:
                return {
                    url: 'https://openrouter.ai/api/v1/models',
                    headers: {},
                    read: ids,
                };
        }
    }

    private async get(
        credentials: IAiProviderCredentials,
        { url, headers, params, read }: IAiProviderModelListRequest
    ): Promise<string[]> {
        try {
            const response = await firstValueFrom(
                this.httpService.get(url, {
                    headers,
                    ...(params && { params }),
                    timeout: AI_PROVIDER_TEST_TIMEOUT_MS,
                })
            );

            return read(response.data);
        } catch (error: unknown) {
            const status = isAxiosError(error)
                ? error.response?.status
                : undefined;

            // Google answers a bad key with 400 API_KEY_INVALID.
            const refused =
                status === 401 ||
                status === 403 ||
                (status === 400 &&
                    credentials.kind === ENUM_AI_PROVIDER_KIND.GOOGLE);

            throw refused
                ? this.error(
                      ENUM_AI_PROVIDER_STATUS_CODE_ERROR.KEY_REJECTED,
                      'aiProvider.error.keyRejected'
                  )
                : // The cause lets the HTTP filter report a provider failure to
                  // Sentry; a refused key is the owner's to fix, so it has none.
                  this.error(
                      ENUM_AI_PROVIDER_STATUS_CODE_ERROR.UNREACHABLE,
                      'aiProvider.error.unreachable',
                      error
                  );
        }
    }

    private bearer(apiKey?: string): Record<string, string> {
        return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
    }

    private error(
        statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR,
        message: string,
        cause?: unknown
    ): BadRequestException {
        return new BadRequestException(
            { statusCode, message },
            cause === undefined ? undefined : { cause }
        );
    }
}
