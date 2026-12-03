import { plainToInstance } from 'class-transformer';
import { AccountGetDetailResponseDto } from 'src/modules/account/dtos/response/account.detail.response.dto';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';

const toDto = (account: object) =>
    plainToInstance(AccountGetDetailResponseDto, account, {
        excludeExtraneousValues: true,
    });

describe('AccountGetDetailResponseDto Telegram channels', () => {
    it('offers only the channels the bot can post in, with the chosen one', () => {
        const dto = toDto({
            id: 'a1',
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            config: {
                postChatId: '-1',
                postChats: [
                    {
                        id: '-1',
                        title: 'Lumi',
                        username: 'lumi',
                        canPost: true,
                        seenAt: '2026-12-03T00:00:00.000Z',
                    },
                    {
                        id: '-2',
                        title: 'Old',
                        canPost: false,
                        seenAt: '2026-12-03T00:00:00.000Z',
                    },
                ],
            },
        });

        expect(dto.telegramPostChatId).toBe('-1');
        expect(dto.telegramPostChats).toEqual([
            { id: '-1', title: 'Lumi', username: 'lumi' },
        ]);
    });

    it('lists no channels for a bot that is in none yet', () => {
        const dto = toDto({
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            config: null,
        });
        expect(dto.telegramPostChats).toEqual([]);
        expect(dto.telegramPostChatId).toBeUndefined();
    });

    it('says nothing about Telegram channels on another kind of account', () => {
        const dto = toDto({
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            config: {
                postChatId: '-1',
                postChats: [{ id: '-1', canPost: true }],
            },
        });
        expect(dto.telegramPostChats).toBeUndefined();
        expect(dto.telegramPostChatId).toBeUndefined();
    });
});
