import { BadRequestException } from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { of, throwError } from 'rxjs';
import { ENUM_AI_PROVIDER_KIND } from 'src/modules/ai-provider/enums/ai-provider.enum';
import { ENUM_AI_PROVIDER_STATUS_CODE_ERROR } from 'src/modules/ai-provider/enums/ai-provider.status-code.enum';
import { AiProviderClientService } from 'src/modules/ai-provider/services/ai-provider-client.service';

const httpError = (status: number) =>
    new AxiosError('fail', String(status), undefined, undefined, {
        status,
        statusText: '',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {},
    });

describe('AiProviderClientService', () => {
    let http: { get: jest.Mock };
    const build = () => new AiProviderClientService(http as any);

    const failsWith = async (
        promise: Promise<unknown>,
        statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR
    ) => {
        const error = (await promise.catch(e => e)) as BadRequestException;

        expect(error).toBeInstanceOf(BadRequestException);
        expect((error.getResponse() as any).statusCode).toBe(statusCode);
    };

    beforeEach(() => {
        http = { get: jest.fn() };
    });

    it('lists Claude models with the Anthropic headers', async () => {
        http.get.mockReturnValue(
            of({
                data: {
                    data: [
                        { id: 'claude-sonnet-5-6' },
                        { id: 'claude-haiku-5-5' },
                    ],
                },
            })
        );

        const models = await build().listModels({
            kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
            apiKey: 'sk-ant-1',
        });

        expect(models).toEqual(['claude-sonnet-5-6', 'claude-haiku-5-5']);
        expect(http.get).toHaveBeenCalledWith(
            'https://api.anthropic.com/v1/models',
            expect.objectContaining({
                headers: {
                    'x-api-key': 'sk-ant-1',
                    'anthropic-version': '2023-06-01',
                },
                params: { limit: 100 },
            })
        );
    });

    it('lists OpenAI models newest first', async () => {
        http.get.mockReturnValue(
            of({
                data: {
                    data: [
                        { id: 'old', created: 1 },
                        { id: 'new', created: 3 },
                        { id: 'mid', created: 2 },
                    ],
                },
            })
        );

        await expect(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.OPENAI,
                apiKey: 'sk-1',
            })
        ).resolves.toEqual(['new', 'mid', 'old']);
        expect(http.get.mock.calls[0][1].headers).toEqual({
            Authorization: 'Bearer sk-1',
        });
    });

    it('lists Google models that can generate content, without the models/ prefix', async () => {
        http.get.mockReturnValue(
            of({
                data: {
                    models: [
                        {
                            name: 'models/gemini-3-flash',
                            supportedGenerationMethods: ['generateContent'],
                        },
                        {
                            name: 'models/gemini-embedding-001',
                            supportedGenerationMethods: ['embedContent'],
                        },
                    ],
                },
            })
        );

        await expect(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.GOOGLE,
                apiKey: 'AIza1',
            })
        ).resolves.toEqual(['gemini-3-flash']);
        expect(http.get.mock.calls[0][1].headers).toEqual({
            'x-goog-api-key': 'AIza1',
        });
    });

    it('lists Workers AI text models for the account', async () => {
        http.get.mockReturnValue(
            of({
                data: {
                    result: [
                        { name: '@cf/meta/llama-4-scout-17b-16e-instruct' },
                    ],
                },
            })
        );

        await build().listModels({
            kind: ENUM_AI_PROVIDER_KIND.WORKERS_AI,
            apiKey: 'cf',
            accountId: 'a'.repeat(32),
        });

        expect(http.get.mock.calls[0][0]).toBe(
            `https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/ai/models/search`
        );
        expect(http.get.mock.calls[0][1].params).toEqual({
            task: 'Text Generation',
            per_page: 100,
        });
    });

    it('lists Bedrock models in the chosen region', async () => {
        http.get.mockReturnValue(
            of({ data: { data: [{ id: 'openai.gpt-oss-120b' }] } })
        );

        await build().listModels({
            kind: ENUM_AI_PROVIDER_KIND.BEDROCK,
            apiKey: 'bedrock',
            region: 'us-east-1',
        });

        expect(http.get.mock.calls[0][0]).toBe(
            'https://bedrock-mantle.us-east-1.api.aws/v1/models'
        );
    });

    it('checks an OpenRouter key, then lists its models', async () => {
        http.get
            .mockReturnValueOnce(of({ data: { data: { label: 'k' } } }))
            .mockReturnValueOnce(of({ data: { data: [{ id: 'a/b' }] } }));

        await expect(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
                apiKey: 'sk-or-1',
            })
        ).resolves.toEqual(['a/b']);
        expect(http.get.mock.calls[0][0]).toBe(
            'https://openrouter.ai/api/v1/key'
        );
        expect(http.get.mock.calls[0][1].headers).toEqual({
            Authorization: 'Bearer sk-or-1',
        });
    });

    it('calls another service at its base URL, with no auth header when it has no key', async () => {
        http.get.mockReturnValue(of({ data: { data: [{ id: 'qwen3' }] } }));

        await build().listModels({
            kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
            baseUrl: 'http://ollama:11434/v1/',
        });

        expect(http.get.mock.calls[0][0]).toBe('http://ollama:11434/v1/models');
        expect(http.get.mock.calls[0][1].headers).toEqual({});
    });

    it('says the key was refused on 401 or 403', async () => {
        http.get.mockReturnValue(throwError(() => httpError(401)));

        await failsWith(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.OPENAI,
                apiKey: 'bad',
            }),
            ENUM_AI_PROVIDER_STATUS_CODE_ERROR.KEY_REJECTED
        );
    });

    it('says the service could not be reached on other failures', async () => {
        http.get.mockReturnValue(throwError(() => new Error('ECONNREFUSED')));

        await failsWith(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
                baseUrl: 'http://nowhere/v1',
            }),
            ENUM_AI_PROVIDER_STATUS_CODE_ERROR.UNREACHABLE
        );
    });

    it('keeps the failure as the cause for Sentry, but not for a refused key', async () => {
        const down = new Error('ECONNREFUSED');
        http.get.mockReturnValueOnce(throwError(() => down));
        const unreachable = await build()
            .listModels({ kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk' })
            .catch(e => e);

        http.get.mockReturnValueOnce(throwError(() => httpError(401)));
        const refused = await build()
            .listModels({ kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'bad' })
            .catch(e => e);

        expect(unreachable.cause).toBe(down);
        expect(refused.cause).toBeUndefined();
    });

    it('says so when the provider lists no models', async () => {
        http.get.mockReturnValue(of({ data: { data: [] } }));

        await failsWith(
            build().listModels({
                kind: ENUM_AI_PROVIDER_KIND.OPENAI,
                apiKey: 'sk',
            }),
            ENUM_AI_PROVIDER_STATUS_CODE_ERROR.NO_MODELS
        );
    });
});
