import { HttpService } from '@nestjs/axios';
import { of } from 'rxjs';
import { ChatbotModelCatalogService } from '../../../../src/modules/chatbot/services/chatbot-model-catalog.service';

const raw = (over = {}) => ({
    id: 'anthropic/claude-sonnet-4.5',
    name: 'Claude Sonnet 4.5',
    description: 'x',
    context_length: 200000,
    architecture: { input_modalities: ['text'], output_modalities: ['text'] },
    supported_parameters: ['tools', 'temperature'],
    ...over,
});

describe('ChatbotModelCatalogService', () => {
    const makeSvc = (models: any[]) => {
        const http = {
            get: jest.fn().mockReturnValue(of({ data: { data: models } })),
        } as unknown as HttpService;
        return { svc: new ChatbotModelCatalogService(http), http };
    };

    it('maps and derives provider', async () => {
        const { svc } = makeSvc([raw()]);
        const out = await svc.list();
        expect(out[0]).toEqual({
            id: 'anthropic/claude-sonnet-4.5',
            name: 'Claude Sonnet 4.5',
            provider: 'anthropic',
            contextLength: 200000,
            description: 'x',
        });
    });

    it('drops models without tools or text io', async () => {
        const { svc } = makeSvc([
            raw({ id: 'a/no-tools', supported_parameters: ['temperature'] }),
            raw({
                id: 'a/img-out',
                architecture: {
                    input_modalities: ['text'],
                    output_modalities: ['image'],
                },
            }),
        ]);
        expect(await svc.list()).toHaveLength(0);
    });

    it('caches within TTL (one upstream call)', async () => {
        const { svc, http } = makeSvc([raw()]);
        await svc.list();
        await svc.list();
        expect(http.get as jest.Mock).toHaveBeenCalledTimes(1);
    });

    it('lists decisions models without the tools filter, one cache per filter', async () => {
        const { svc, http } = makeSvc([
            raw({
                id: '~typesafe/jev-latest',
                name: 'TypeSafe: Jev Latest',
                supported_parameters: [],
                architecture: {
                    input_modalities: ['text', 'image'],
                    output_modalities: ['decisions'],
                },
            }),
        ]);
        const decisions = {
            input: 'text',
            output: 'decisions',
            tools: false,
        } as const;

        const out = await svc.list(decisions);
        await svc.list(decisions);

        expect(out.map(m => [m.id, m.provider])).toEqual([
            ['~typesafe/jev-latest', 'typesafe'],
        ]);
        expect((http.get as jest.Mock).mock.calls[0][1].params).toEqual({
            input_modalities: 'text',
            output_modalities: 'decisions',
        });
        expect(await svc.list()).toHaveLength(0);
        expect(http.get as jest.Mock).toHaveBeenCalledTimes(2);
    });

    it('lists image-input models for a vision picker', async () => {
        const { svc } = makeSvc([
            raw({ id: 'a/text-only' }),
            raw({
                id: 'z-ai/glm-5.3-flash',
                supported_parameters: [],
                architecture: {
                    input_modalities: ['text', 'image'],
                    output_modalities: ['text'],
                },
            }),
        ]);

        const out = await svc.list({
            input: 'image',
            output: 'text',
            tools: false,
        });

        expect(out.map(m => m.id)).toEqual(['z-ai/glm-5.3-flash']);
    });
});
