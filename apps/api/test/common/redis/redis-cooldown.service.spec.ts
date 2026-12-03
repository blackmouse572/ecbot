import { RedisCooldownService } from '@app/common/redis/redis-cooldown.service';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';

describe('RedisCooldownService', () => {
    const set = jest.fn();
    const del = jest.fn();
    const build = (available = true) =>
        new RedisCooldownService(
            { client: { set, del } } as unknown as RedisConnectionProvider,
            available
        );

    beforeEach(() => {
        set.mockReset();
        del.mockReset();
    });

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

    it('releases a cooldown so a send that failed does not cost the wait', async () => {
        del.mockResolvedValue(1);

        await build().release('k');

        expect(del).toHaveBeenCalledWith('cooldown:k');
    });

    it('never throws on release when Redis is down', async () => {
        del.mockRejectedValue(new Error('down'));

        await expect(build().release('k')).resolves.toBeUndefined();
        await build(false).release('k');
        expect(del).toHaveBeenCalledTimes(1);
    });
});
