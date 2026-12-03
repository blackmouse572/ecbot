import { RedisCooldownService } from '@app/common/redis/redis-cooldown.service';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';

describe('RedisCooldownService', () => {
    const set = jest.fn();
    const build = (available = true) =>
        new RedisCooldownService(
            { client: { set } } as unknown as RedisConnectionProvider,
            available
        );

    beforeEach(() => set.mockReset());

    it('starts a cooldown with SET NX EX, shared across pods', async () => {
        set.mockResolvedValue('OK');

        await expect(build().start('k', 60)).resolves.toBe(true);
        expect(set).toHaveBeenCalledWith('cooldown:k', '1', 'EX', 60, 'NX');
    });

    it('refuses while a cooldown on the same key is running', async () => {
        set.mockResolvedValue(null);

        await expect(build().start('k', 60)).resolves.toBe(false);
    });

    it('lets the action through when Redis is down (the IP throttle still applies)', async () => {
        set.mockRejectedValue(new Error('down'));

        await expect(build().start('k', 60)).resolves.toBe(true);
        await expect(build(false).start('k', 60)).resolves.toBe(true);
    });
});
