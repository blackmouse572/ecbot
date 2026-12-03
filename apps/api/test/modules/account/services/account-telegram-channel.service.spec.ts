import { BadRequestException } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { AccountTelegramChannelService } from 'src/modules/account/services/account-telegram-channel.service';

const at = (s: number) => new Date(1_700_000_000_000 + s * 1000);

function setup(config: object | null = null) {
    const bot: any = {
        id: 'a1',
        externalId: '777',
        type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
        config,
    };
    const accountRepository = {
        findOne: jest.fn(async () => bot),
        save: jest.fn(async (a: unknown) => a),
    };
    const service = new AccountTelegramChannelService(accountRepository as any);
    return { bot, accountRepository, service };
}

const lumi = { id: '-1001', title: 'Lumi Deals', username: 'lumideals' };

describe('AccountTelegramChannelService.record', () => {
    it('remembers a channel the bot can post in, and posts there when none is chosen yet', async () => {
        const { bot, accountRepository, service } = setup();

        await service.record('777', { ...lumi, canPost: true }, at(1));

        expect(accountRepository.findOne).toHaveBeenCalledWith({
            externalId: '777',
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
        });
        expect(bot.config).toEqual({
            postChatId: '-1001',
            postChatTitle: 'Lumi Deals',
            postChatUsername: 'lumideals',
            postChats: [
                { ...lumi, canPost: true, seenAt: at(1).toISOString() },
            ],
        });
        expect(accountRepository.save).toHaveBeenCalledWith(bot);
    });

    it('keeps the chosen channel when the bot joins another one', async () => {
        const { bot, service } = setup();
        await service.record('777', { ...lumi, canPost: true }, at(1));
        await service.record(
            '777',
            { id: '-1002', title: 'Lumi VIP', canPost: true },
            at(2)
        );

        expect(bot.config.postChatId).toBe('-1001');
        expect(bot.config.postChats.map((c: any) => c.id)).toEqual([
            '-1001',
            '-1002',
        ]);
    });

    it('when the bot loses posting rights in the chosen channel, moves to another it can post in', async () => {
        const { bot, service } = setup();
        await service.record('777', { ...lumi, canPost: true }, at(1));
        await service.record(
            '777',
            { id: '-1002', title: 'Lumi VIP', canPost: true },
            at(2)
        );
        await service.record('777', { ...lumi, canPost: false }, at(3));

        expect(bot.config).toMatchObject({
            postChatId: '-1002',
            postChatTitle: 'Lumi VIP',
            postChatUsername: undefined,
        });
    });

    it('clears the channel when the bot can post nowhere', async () => {
        const { bot, service } = setup();
        await service.record('777', { ...lumi, canPost: true }, at(1));
        await service.record('777', { ...lumi, canPost: false }, at(2));

        expect(bot.config.postChatId).toBeUndefined();
        expect(bot.config.postChats).toEqual([
            { ...lumi, canPost: false, seenAt: at(2).toISOString() },
        ]);
    });

    it('ignores a change older than the one it already has (tasks can arrive out of order)', async () => {
        const { bot, service } = setup();
        await service.record('777', { ...lumi, canPost: false }, at(5));
        await service.record('777', { ...lumi, canPost: true }, at(4));

        expect(bot.config.postChatId).toBeUndefined();
        expect(bot.config.postChats[0].canPost).toBe(false);
    });

    it('does nothing for a bot that is not connected', async () => {
        const { accountRepository, service } = setup();
        accountRepository.findOne.mockResolvedValueOnce(null);

        await service.record('999', { ...lumi, canPost: true }, at(1));

        expect(accountRepository.save).not.toHaveBeenCalled();
    });
});

describe('AccountTelegramChannelService.choose', () => {
    it('sets the channel the bot posts in', async () => {
        const { bot, accountRepository, service } = setup({
            postChatId: '-1001',
            postChats: [
                { ...lumi, canPost: true, seenAt: at(1).toISOString() },
                {
                    id: '-1002',
                    title: 'Lumi VIP',
                    canPost: true,
                    seenAt: at(2).toISOString(),
                },
            ],
        });

        await service.choose(bot, '-1002', 'u1');

        expect(bot.config).toMatchObject({
            postChatId: '-1002',
            postChatTitle: 'Lumi VIP',
            postChatUsername: undefined,
        });
        expect(accountRepository.save).toHaveBeenCalledWith(bot, {
            actionBy: 'u1',
        });
    });

    it('refuses a channel the bot cannot post in', async () => {
        const { bot, accountRepository, service } = setup({
            postChats: [
                { ...lumi, canPost: false, seenAt: at(1).toISOString() },
            ],
        });

        await expect(service.choose(bot, '-1001', 'u1')).rejects.toThrow(
            BadRequestException
        );
        await expect(service.choose(bot, '-9', 'u1')).rejects.toThrow(
            BadRequestException
        );
        expect(accountRepository.save).not.toHaveBeenCalled();
    });
});
