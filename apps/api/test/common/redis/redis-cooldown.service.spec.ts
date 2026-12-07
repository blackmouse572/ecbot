import { Logger } from '@nestjs/common';
import { RedisCooldownService } from '@app/common/redis/redis-cooldown.service';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

describe('RedisCooldownService', () => {
    const set = jest.fn();
    const del = jest.fn();
    const build = () =>
        new RedisCooldownService(
            { client: { set, del } } as unknown as RedisConnectionProvider,
            new RedisFailoverService()
        );

    beforeEach(() => {
        set.mockReset();
        del.mockReset();
        jest.spyOn(Logger.prototype, 'error').mockImplementation(
            () => undefined
        );
    });

    afterEach(() => jest.restoreAllMocks());

    it('starts a cooldown with SET NX EX, shared across pods', async () => {
        set.mockResolvedValue('OK');

        await expect(build().start('k', 60)).resolves.toBe(true);
        expect(set).toHaveBeenCalledWith('cooldown:k', '1', 'EX', 60, 'NX');
    });

    it('refuses while a cooldown on the same key is running', async () => {
        set.mockResolvedValue(null);

        await expect(build().start('k', 60)).resolves.toBe(false);
    });

    it('keeps the cooldown in memory while Redis is down', async () => {
        set.mockRejectedValue(new Error('down'));
        const cooldown = build();

        await expect(cooldown.start('k', 60)).resolves.toBe(true);
        await expect(cooldown.start('k', 60)).resolves.toBe(false);
        await expect(cooldown.start('other', 60)).resolves.toBe(true);
    });

    it('releases a cooldown so a send that failed does not cost the wait', async () => {
        del.mockResolvedValue(1);

        await build().release('k');

        expect(del).toHaveBeenCalledWith('cooldown:k');
    });

    it('releases the in-memory cooldown and never throws while Redis is down', async () => {
        set.mockRejectedValue(new Error('down'));
        del.mockRejectedValue(new Error('down'));
        const cooldown = build();
        await cooldown.start('k', 60);

        await expect(cooldown.release('k')).resolves.toBeUndefined();
        await expect(cooldown.start('k', 60)).resolves.toBe(true);
    });
});
