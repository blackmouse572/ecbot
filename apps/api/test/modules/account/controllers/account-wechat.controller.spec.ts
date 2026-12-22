import { NotFoundException } from '@nestjs/common';
import { AccountWechatController } from '../../../../src/modules/account/controllers/account-wechat.controller';
import { ENUM_ACCOUNT_TYPE } from '../../../../src/modules/account/enums/account.enum';
import { UserEntity } from '../../../../src/modules/user/repository/entities/user.entity';

const accountService = { findOne: jest.fn() };
const provisionService = {
    provisionWechat: jest.fn(),
    wechatServerConfig: jest.fn(),
    wechatEgressIps: jest.fn(),
};
const activityService = { createByUser: jest.fn() };

const controller = new AccountWechatController(
    accountService as any,
    provisionService as any,
    activityService as any
);

const workspace = { id: 'ws-1' } as any;
const user = { id: 'user-1' } as UserEntity;
const WECHAT_CONFIG = {
    id: 'acc-wx',
    serverUrl: 'https://api.example.com/api/v1/public/webhooks/wechat/wx1',
    token: 'tok',
    egressIps: ['34.1.2.3'],
};

describe('AccountWechatController', () => {
    beforeEach(() => jest.clearAllMocks());

    it('lists the IPs to whitelist before connecting WeChat', async () => {
        provisionService.wechatEgressIps.mockReturnValue(['34.1.2.3']);

        const { data } = await controller.wechatSetup();

        expect(data).toEqual({ egressIps: ['34.1.2.3'] });
    });

    it('connects WeChat, logs it and returns the server settings', async () => {
        const account = { id: 'acc-wx' };
        provisionService.provisionWechat.mockResolvedValue({
            account,
            token: 'tok',
        });
        provisionService.wechatServerConfig.mockReturnValue(WECHAT_CONFIG);
        const body = {
            name: 'Moc',
            appId: 'wx1',
            appSecret: 's',
            encodingAesKey: 'k'.repeat(43),
        };

        const { data } = await controller.provisionWechat('ws-1', body, user);

        expect(provisionService.provisionWechat).toHaveBeenCalledWith({
            workspaceId: 'ws-1',
            ...body,
            actionBy: 'user-1',
        });
        expect(provisionService.wechatServerConfig).toHaveBeenCalledWith(
            account
        );
        expect(data).toBe(WECHAT_CONFIG);
        expect(activityService.createByUser).toHaveBeenCalledWith(
            user,
            expect.objectContaining({
                metadata: {
                    accountId: 'acc-wx',
                    type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
                    name: 'Moc',
                },
            })
        );
    });

    it('shows the WeChat settings only for a WeChat channel of this workspace', async () => {
        accountService.findOne.mockResolvedValue(null);

        await expect(
            controller.wechatServerConfig(workspace, 'acc-x')
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(accountService.findOne).toHaveBeenCalledWith({
            id: 'acc-x',
            workspace: 'ws-1',
            type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
        });
    });
});
