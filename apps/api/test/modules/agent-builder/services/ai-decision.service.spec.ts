import { of } from 'rxjs';
import type { HttpService } from '@nestjs/axios';

jest.mock('@app/common/utils/gcp-id-token.util', () => ({
    getInternalAuthHeader: jest.fn(async () => ({
        Authorization: 'Bearer id-token',
    })),
}));

import { getInternalAuthHeader } from '@app/common/utils/gcp-id-token.util';
import { AiDecisionService } from '../../../../src/modules/agent-builder/services/ai-decision.service';

const config = {
    get: (k: string) =>
        (
            ({
                'ai.backend.url': 'http://ai:8000',
                'agentBuilder.decisionTimeoutMs': 15000,
                'ai.internalToken': 'internal',
            }) as Record<string, unknown>
        )[k],
} as any;

describe('AiDecisionService', () => {
    it('posts state and questions to apps/ai and returns the answers', async () => {
        const post = jest.fn(() =>
            of({
                data: { data: { answers: { a: { type: 'noul', noul: 0.9 } } } },
            })
        );
        const s = new AiDecisionService({ post } as any, config);
        const out = await s.systemOne('hello', {
            a: { type: 'noul', instructions: 'q' },
        });
        expect(out).toEqual({ a: { type: 'noul', noul: 0.9 } });
        const [url, body, opts] = post.mock.calls[0] as unknown as [
            string,
            unknown,
            { timeout: number; headers: Record<string, string> },
        ];
        expect(url).toBe('http://ai:8000/api/decision/system-one');
        expect(body).toEqual({
            state: 'hello',
            questions: { a: { type: 'noul', instructions: 'q' } },
        });
        expect(opts.timeout).toBe(15000);
        expect(getInternalAuthHeader).toHaveBeenCalledWith('http://ai:8000');
        // apps/ai rejects decision calls without the shared internal token.
        expect(opts.headers).toEqual({
            Authorization: 'Bearer id-token',
            'X-Internal-Token': 'internal',
            'Content-Type': 'application/json',
        });
    });

    it('returns no answers when apps/ai sends none', async () => {
        const s = new AiDecisionService(
            { post: () => of({ data: {} }) } as any,
            config
        );
        await expect(s.systemOne('x', {})).resolves.toEqual({});
    });

    // The handoff check runs before the customer sees any reply, so it cannot
    // wait the agent builder's 8s.
    it('uses a caller-given timeout over the configured one', async () => {
        const post = jest.fn(() => of({ data: {} }));
        const s = new AiDecisionService({ post } as any, config);
        await s.systemOne('x', {}, 5000);
        const [, , opts] = post.mock.calls[0] as unknown as [
            string,
            unknown,
            { timeout: number },
        ];
        expect(opts.timeout).toBe(5000);
    });

    // #623: text details have their own chat-model call on apps/ai.
    it('posts state and fields to the extract endpoint and returns the answers', async () => {
        const post = jest.fn(() =>
            of({
                data: {
                    data: {
                        answers: { business_name: 'Mây' },
                        model: 'google/gemini-2.5-flash',
                    },
                },
            })
        );
        const s = new AiDecisionService(
            { post } as unknown as HttpService,
            config
        );
        const out = await s.extract('hello', {
            business_name: 'What is the business called?',
        });
        expect(out).toEqual({
            answers: { business_name: 'Mây' },
            usage: null,
            model: 'google/gemini-2.5-flash',
            failed: false,
        });
        const [url, body, opts] = post.mock.calls[0] as unknown as [
            string,
            unknown,
            { timeout: number },
        ];
        expect(url).toBe('http://ai:8000/api/decision/extract');
        expect(body).toEqual({
            state: 'hello',
            fields: { business_name: 'What is the business called?' },
        });
        expect(opts.timeout).toBe(15000);
    });

    // #256: opening the builder wakes apps/ai, which scales to zero, so the
    // suggestion does not pay its cold start.
    it('wakes apps/ai through its health check, with the internal auth headers', async () => {
        const get = jest.fn(() => of({ data: {} }));
        const s = new AiDecisionService({ get } as any, config);
        await s.warm();
        const [url, opts] = get.mock.calls[0] as unknown as [
            string,
            { headers: Record<string, string> },
        ];
        expect(url).toBe('http://ai:8000/health');
        expect(opts.headers).toEqual(
            expect.objectContaining({ Authorization: 'Bearer id-token' })
        );
    });
});
