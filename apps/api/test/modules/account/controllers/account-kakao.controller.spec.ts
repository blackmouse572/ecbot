import { NotFoundException } from '@nestjs/common';
import { AccountKakaoController } from '../../../../src/modules/account/controllers/account-kakao.controller';
import { ENUM_ACCOUNT_TYPE } from '../../../../src/modules/account/enums/account.enum';
import { UserEntity } from '../../../../src/modules/user/repository/entities/user.entity';

const accountService = { findOne: jest.fn() };
const provisionService = {
    provisionKakao: jest.fn(),
    kakaoSkillUrl: jest.fn(),
};
const activityService = { createByUser: jest.fn() };

const controller = new AccountKakaoController(
    accountService as any,
    provisionService as any,
    activityService as any
);

const workspace = { id: 'ws-1' } as any;
const user = { id: 'user-1' } as UserEntity;
describe('AccountKakaoController', () => {
    beforeEach(() => jest.clearAllMocks());

    it('creates a KakaoTalk channel and returns its skill URL', async () => {
        const account = { id: 'acc-k' };
        provisionService.provisionKakao.mockResolvedValue({ account });
        provisionService.kakaoSkillUrl.mockReturnValue({
            id: 'acc-k',
            skillUrl: 'https://x/kakao/key/secret',
        });

        const { data } = await controller.provisionKakao(
            'ws-1',
            { name: 'Moc Kakao' },
            user
        );

        expect(provisionService.provisionKakao).toHaveBeenCalledWith({
            workspaceId: 'ws-1',
            name: 'Moc Kakao',
            actionBy: 'user-1',
        });
        expect(data.skillUrl).toBe('https://x/kakao/key/secret');
        expect(activityService.createByUser).toHaveBeenCalled();
    });

    it('shows the skill URL only for a KakaoTalk channel of this workspace', async () => {
        accountService.findOne.mockResolvedValue(null);

        await expect(
            controller.kakaoSkill(workspace, 'acc-x')
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns the skill URL of an existing KakaoTalk channel', async () => {
        const account = { id: 'acc-k' };
        accountService.findOne.mockResolvedValue(account);
        provisionService.kakaoSkillUrl.mockReturnValue({
            id: 'acc-k',
            skillUrl: 'u',
        });

        const { data } = await controller.kakaoSkill(workspace, 'acc-k');

        expect(accountService.findOne).toHaveBeenCalledWith({
            id: 'acc-k',
            workspace: 'ws-1',
            type: ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
        });
        expect(data).toEqual({ id: 'acc-k', skillUrl: 'u' });
    });
});
