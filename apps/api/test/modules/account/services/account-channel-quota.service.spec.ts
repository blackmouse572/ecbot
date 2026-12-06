import { UnprocessableEntityException } from '@nestjs/common';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../../../../src/modules/account/enums/account.status-code.enum';
import { AccountChannelQuotaService } from '../../../../src/modules/account/services/account-channel-quota.service';

describe('AccountChannelQuotaService', () => {
    const accounts = { countChannelsByWorkspace: jest.fn() };
    const channelLimit = { getChannelLimit: jest.fn() };

    const build = (withSeam = true) =>
        new AccountChannelQuotaService(
            accounts as any,
            withSeam ? (channelLimit as any) : undefined
        );

    beforeEach(() => jest.clearAllMocks());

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
            errors: { used: 2, limit: 2 },
        });
    });

    it('refuses a workspace already past its limit (kept channels from before)', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(5);

        await expect(build().assertCanAdd('ws-1')).rejects.toBeInstanceOf(
            UnprocessableEntityException
        );
        await expect(build().freeSlots('ws-1')).resolves.toBe(0);
    });

    it('allows a channel while one is free', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(2);
        accounts.countChannelsByWorkspace.mockResolvedValue(1);

        await expect(build().assertCanAdd('ws-1')).resolves.toBeUndefined();
        await expect(build().freeSlots('ws-1')).resolves.toBe(1);
    });

    it('is unlimited when the plan sets no limit', async () => {
        channelLimit.getChannelLimit.mockResolvedValue(null);
        accounts.countChannelsByWorkspace.mockResolvedValue(40);

        await expect(build().assertCanAdd('ws-1')).resolves.toBeUndefined();
        await expect(build().freeSlots('ws-1')).resolves.toBeNull();
    });

    it('is unlimited in the public build (no seam)', async () => {
        accounts.countChannelsByWorkspace.mockResolvedValue(40);

        await expect(build(false).getUsage('ws-1')).resolves.toEqual({
            used: 40,
            limit: null,
        });
        await expect(build(false).freeSlots('ws-1')).resolves.toBeNull();
    });
});
