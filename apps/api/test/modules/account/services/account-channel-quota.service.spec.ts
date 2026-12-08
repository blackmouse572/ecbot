import { UnprocessableEntityException } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '../../../../src/modules/account/enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../../../../src/modules/account/enums/account.status-code.enum';
import { AccountChannelQuotaService } from '../../../../src/modules/account/services/account-channel-quota.service';

/**
 * An in-memory workspace: `withWorkspaceLock` runs callers one after the
 * other, as the row lock does in Postgres.
 */
function makeAccounts(connected: string[]) {
    let queue: Promise<unknown> = Promise.resolve();
    return {
        connected,
        withWorkspaceLock: jest.fn(
            (_ws: string, work: () => Promise<unknown>) => {
                const run = queue.then(work);
                queue = run.catch(() => undefined);
                return run;
            }
        ),
        countChannelsByWorkspace: jest.fn(async () => connected.length),
        existsInWorkspace: jest.fn(async (id: string) =>
            connected.includes(id)
        ),
    };
}

const page = (externalId: string) => ({
    externalId,
    name: externalId,
    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
});

describe('AccountChannelQuotaService', () => {
    const channelLimit = { getChannelLimit: jest.fn() };

    const build = (
        accounts: ReturnType<typeof makeAccounts>,
        withSeam = true
    ) =>
        new AccountChannelQuotaService(
            accounts as any,
            withSeam ? (channelLimit as any) : undefined
        );

    /** One connect: take a channel for `id`, then save it. */
    const connect = (
        service: AccountChannelQuotaService,
        accounts: ReturnType<typeof makeAccounts>,
        id: string
    ) =>
        service.withSlots('ws-1', async slots => {
            await slots.take(id);
            await new Promise(resolve => setImmediate(resolve));
            accounts.connected.push(id);
        });

    beforeEach(() => jest.clearAllMocks());

    describe('getQuota', () => {
        it('reports channels used against the plan limit', async () => {
            channelLimit.getChannelLimit.mockResolvedValue(2);
            const accounts = makeAccounts(['a', 'b']);

            await expect(build(accounts).getQuota('ws-1')).resolves.toEqual({
                used: 2,
                limit: 2,
            });
        });

        it('reports no limit, without counting, in the public build', async () => {
            const accounts = makeAccounts(['a']);

            await expect(
                build(accounts, false).getQuota('ws-1')
            ).resolves.toEqual({ used: 0, limit: null });
            expect(accounts.countChannelsByWorkspace).not.toHaveBeenCalled();
        });
    });

    it('refuses a new channel once the plan is full', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        const accounts = makeAccounts(['a', 'b']);

        const err = await connect(build(accounts), accounts, 'c').catch(e => e);

        expect(err).toBeInstanceOf(UnprocessableEntityException);
        expect(err.getResponse()).toMatchObject({
            statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.CHANNEL_LIMIT_EXCEEDED,
            message: 'account.error.channelLimitExceeded',
        });
        expect(accounts.connected).toEqual(['a', 'b']);
    });

    it('refuses a workspace already past its limit, and keeps its channels', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        const accounts = makeAccounts(['a', 'b', 'c', 'd']);

        await expect(
            connect(build(accounts), accounts, 'e')
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(accounts.connected).toHaveLength(4);
    });

    it('lets only one of two connects racing for the last channel through', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        const accounts = makeAccounts(['a']);
        const service = build(accounts);

        const results = await Promise.allSettled([
            connect(service, accounts, 'telegram'),
            connect(service, accounts, 'widget'),
        ]);

        expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected']);
        expect(accounts.connected).toEqual(['a', 'telegram']);
    });

    it('hands out the free channels once each, and none for a re-link', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        const accounts = makeAccounts(['already-here']);

        const skipped = await build(accounts).withSlots('ws-1', async slots => {
            await expect(slots.takeOrSkip(page('already-here'))).resolves.toBe(
                true
            );
            await expect(slots.takeOrSkip(page('new-1'))).resolves.toBe(true);
            await expect(slots.takeOrSkip(page('new-2'))).resolves.toBe(false);
            await expect(slots.take('new-3')).rejects.toBeInstanceOf(
                UnprocessableEntityException
            );
            return slots.skipped;
        });

        expect(skipped.map(s => s.externalId)).toEqual(['new-2']);
    });

    it('counts and locks nothing when the plan sets no limit', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(null);
        const accounts = makeAccounts(['a', 'b', 'c']);

        await connect(build(accounts), accounts, 'd');

        expect(accounts.countChannelsByWorkspace).not.toHaveBeenCalled();
        expect(accounts.withWorkspaceLock).not.toHaveBeenCalled();
    });

    it('counts and locks nothing in the public build (no seam)', async () => {
        const accounts = makeAccounts(['a', 'b', 'c']);

        await connect(build(accounts, false), accounts, 'd');

        expect(accounts.countChannelsByWorkspace).not.toHaveBeenCalled();
        expect(accounts.withWorkspaceLock).not.toHaveBeenCalled();
    });
});
