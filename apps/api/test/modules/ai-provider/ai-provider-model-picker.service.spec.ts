import { ENUM_AI_PROVIDER_KIND } from 'src/modules/ai-provider/enums/ai-provider.enum';
import { AiProviderModelPickerService } from 'src/modules/ai-provider/services/ai-provider-model-picker.service';

describe('AiProviderModelPickerService', () => {
    const picker = new AiProviderModelPickerService();

    it('picks Sonnet to reply and Haiku for small jobs and photos on Claude', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.ANTHROPIC, [
                'claude-opus-5-6',
                'claude-sonnet-5-6',
                'claude-haiku-5-5',
                'claude-sonnet-4-6',
            ])
        ).toEqual({
            chat: 'claude-sonnet-5-6',
            helper: 'claude-haiku-5-5',
            vision: 'claude-haiku-5-5',
        });
    });

    it('skips non-chat models and picks a mini model for small jobs on OpenAI', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.OPENAI, [
                'gpt-image-2',
                'text-embedding-3-small',
                'whisper-1',
                'gpt-6.2-sol',
                'gpt-5.4-mini',
            ])
        ).toEqual({
            chat: 'gpt-6.2-sol',
            helper: 'gpt-5.4-mini',
            vision: 'gpt-5.4-mini',
        });
    });

    it('picks Flash to reply and Flash-Lite for small jobs on Google AI', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.GOOGLE, [
                'gemini-3-pro',
                'gemini-3-flash-image',
                'gemini-3-flash',
                'gemini-3-flash-lite',
                'gemini-embedding-001',
            ])
        ).toEqual({
            chat: 'gemini-3-flash',
            helper: 'gemini-3-flash-lite',
            vision: 'gemini-3-flash-lite',
        });
    });

    it('reads photos on Workers AI only with a model that can', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.WORKERS_AI, [
                '@cf/meta/llama-3.1-8b-instruct',
                '@cf/meta/llama-4-scout-17b-16e-instruct',
            ])
        ).toEqual({
            chat: '@cf/meta/llama-4-scout-17b-16e-instruct',
            helper: '@cf/meta/llama-4-scout-17b-16e-instruct',
            vision: '@cf/meta/llama-4-scout-17b-16e-instruct',
        });

        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.WORKERS_AI, [
                '@cf/meta/llama-3.1-8b-instruct',
            ])
        ).toEqual({
            chat: '@cf/meta/llama-3.1-8b-instruct',
            helper: '@cf/meta/llama-3.1-8b-instruct',
        });
    });

    it('prefers Claude models on Bedrock', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.BEDROCK, [
                'openai.gpt-oss-120b',
                'anthropic.claude-sonnet-5-6',
                'anthropic.claude-haiku-5-5',
            ])
        ).toEqual({
            chat: 'anthropic.claude-sonnet-5-6',
            helper: 'anthropic.claude-haiku-5-5',
            vision: 'anthropic.claude-haiku-5-5',
        });
    });

    it('uses the first model for everything on another service, and no photos', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE, [
                'deepseek-chat',
                'deepseek-reasoner',
            ])
        ).toEqual({ chat: 'deepseek-chat', helper: 'deepseek-chat' });
    });

    it('leaves OpenRouter on its built-in defaults', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.OPENROUTER, ['a/b'])
        ).toBeNull();
    });

    it('picks nothing when no chat model is listed', () => {
        expect(
            picker.pick(ENUM_AI_PROVIDER_KIND.OPENAI, ['whisper-1'])
        ).toBeNull();
    });
});
