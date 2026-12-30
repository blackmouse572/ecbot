import * as Sentry from '@sentry/nestjs';
import { MessengerPlatformAdapter } from '../../../src/modules/platform/adapters/messenger/messenger.platform-adapter';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

describe('MessengerPlatformAdapter.readForLearning', () => {
    it('reports unreadable Page details to Sentry and still reads chats', async () => {
        const get = jest.fn(async (url: string) => {
            if (url.endsWith('/me')) throw new Error('(#10) permission');
            if (url.endsWith('/me/conversations'))
                return { data: { data: [] } };
            throw new Error(`unexpected ${url}`);
        });
        const adapter = new MessengerPlatformAdapter(
            { get: () => undefined } as any,
            { axiosRef: { get } } as any,
            { decryptToken: () => 'TOKEN' } as any
        );

        const read = await adapter.readForLearning(
            { id: 'acc-1', accessToken: 'enc' } as any,
            { since: new Date('2026-12-01'), maxChats: 20 }
        );

        expect(read).toEqual({ profile: [], chats: [] });
        expect(get).toHaveBeenCalledWith(
            expect.stringMatching(/\/me\/conversations$/),
            expect.anything()
        );
        expect(Sentry.captureException).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                tags: { feature: 'agent_learn', step: 'page_profile' },
                extra: { accountId: 'acc-1' },
            })
        );
    });
});
