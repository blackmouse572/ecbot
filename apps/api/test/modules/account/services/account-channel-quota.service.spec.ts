import { UnprocessableEntityException } from '@nestjs/common';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../../../../src/modules/account/enums/account.status-code.enum';
import { AccountChannelQuotaService } from '../../../../src/modules/account/services/account-channel-quota.service';

describe('AccountChannelQuotaService', () => {
    const accounts = {
        countChannelsByWorkspace: jest.fn(),
        existsInWorkspace: jest.fn().mockResolvedValue(false),
    };
    const channelLimit = { getChannelLimit: jest.fn() };

    const build = (withSeam = true) =>
        new AccountChannelQuotaService(
            accounts as any,
            withSeam ? (channelLimit as any) : undefined
        );

    beforeEach(() => {
        jest.clearAllMocks();
        accounts.existsInWorkspace.mockResolvedValue(false);
    });

    it('refuses a new channel once the plan is full', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(2);

        const err = await build()
            .assertCanAdd('ws-1')
            .catch(e => e);

        expect(err).toBeInstanceOf(UnprocessableEntityException);
        expect(err.getResponse()).toMatchObject({
            statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.CHANNEL_LIMIT_EXCEEDED,
            message: 'account.error.channelLimitExceeded',
        });
    });

    it('refuses a workspace already past its limit (kept channels from before)', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(5);

        await expect(build().assertCanAdd('ws-1')).rejects.toBeInstanceOf(
            UnprocessableEntityException
        );
    });

    it('allows a channel while one is free', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(1);

        await expect(build().assertCanAdd('ws-1')).resolves.toBeUndefined();
    });

    it('hands out the free channels once each, and none for a re-link', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(1);
        accounts.existsInWorkspace.mockImplementation(
            async (externalId: string) => externalId === 'already-here'
        );
        const slots = await build().slots('ws-1');

        await expect(
            slots.takeOrSkip({
                externalId: 'already-here',
                name: 'A',
                type: 'FACEBOOK_PAGE' as any,
            })
        ).resolves.toBe(true);
        await expect(
            slots.takeOrSkip({
                externalId: 'new-1',
                name: 'B',
                type: 'FACEBOOK_PAGE' as any,
            })
        ).resolves.toBe(true);
        await expect(
            slots.takeOrSkip({
                externalId: 'new-2',
                name: 'C',
                type: 'FACEBOOK_PAGE' as any,
            })
        ).resolves.toBe(false);
        expect(slots.skipped.map(s => s.externalId)).toEqual(['new-2']);
        await expect(slots.take('new-3')).rejects.toBeInstanceOf(
            UnprocessableEntityException
        );
    });

    it('counts nothing when the plan sets no limit', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(null);

        await expect(build().assertCanAdd('ws-1')).resolves.toBeUndefined();
        expect(accounts.countChannelsByWorkspace).not.toHaveBeenCalled();
    });

    it('counts nothing in the public build (no seam)', async () => {
        await expect(
            build(false).assertCanAdd('ws-1')
        ).resolves.toBeUndefined();
        expect(accounts.countChannelsByWorkspace).not.toHaveBeenCalled();
    });
});
