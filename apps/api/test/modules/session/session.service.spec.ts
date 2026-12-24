import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { ENUM_SESSION_STATUS } from '../../../src/modules/session/enums/session.enum';
import { SESSION_LOGIN_CACHE_TTL_MS } from '../../../src/modules/session/constants/session.constant';
import { SessionService } from '../../../src/modules/session/services/session.service';
import { redisFailover } from '../../helpers/redis-failover.helper';

describe('SessionService (geo + activity additions)', () => {
    const nativeUpdate = jest.fn();
    const persist = jest.fn();
    const flush = jest.fn(async () => undefined);
    const getReference = jest.fn((_e: any, id: string) => ({ id }));
    const findOneOrFail = jest.fn();
    const tem = { nativeUpdate, findOneOrFail, getReference };
    const transactional = jest.fn(async (fn: (e: any) => Promise<unknown>) =>
        fn(tem)
    );
    const em = { getReference, nativeUpdate, persist, flush, transactional };
    const createByAdmin = jest.fn(async () => undefined);

    const mockRepo = {
        create: jest.fn(async (e: any) => e),
        updateManyRaw: jest.fn(async () => 2),
        findOneById: jest.fn(),
        find: jest.fn(async () => []),
        findOne: jest.fn(),
        getTotal: jest.fn(async () => 3),
        updateMany: jest.fn(async () => []),
        getEntityManager: jest.fn(() => em),
    };
    const fixedNow = new Date('2026-07-07T12:00:00.000Z');
    const mockDate = {
        create: jest.fn(() => fixedNow),
        forward: jest.fn(() => new Date('2026-07-14T12:00:00.000Z')),
        backward: jest.fn(() => new Date('2026-07-07T11:59:00.000Z')),
    };
    const mockConfig = {
        get: jest.fn((key: string) => {
            if (key === 'auth.jwt.impersonateToken.expirationTime') return 600;
            if (key === 'auth.jwt.impersonateSession.expirationTime')
                return 28800;
            if (key.includes('expirationTime')) return 3600;
            return 'x';
        }),
    };
    const mockCloudTasksClient = {
        enqueue: jest.fn(async () => undefined),
        deleteTask: jest.fn(async () => undefined),
    };
    const mockCache = {
        get: jest.fn(async () => undefined),
        set: jest.fn(async () => undefined),
        del: jest.fn(async () => undefined),
        clear: jest.fn(async () => undefined),
    };
    const mockMessageService = {
        setMessage: jest.fn(() => 'session not found'),
    };

    const build = (cacheFailover = redisFailover()) =>
        new SessionService(
            mockCache as any,
            cacheFailover,
            mockConfig as any,
            mockDate as any,
            mockRepo as any,
            mockMessageService as any,
            { createByAdmin } as any
        );

    beforeEach(() => jest.clearAllMocks());

    describe('create', () => {
        it('creates an active session from the request', async () => {
            const service = build();
            const request: any = {
                hostname: 'h',
                ip: '8.8.8.8',
                protocol: 'https',
                originalUrl: '/x',
                method: 'POST',
                headers: {},
            };

            await service.create(request, { user: 'u1' } as any);

            const created = mockRepo.create.mock.calls[0][0];
            expect(created.ip).toBe('8.8.8.8');
            expect(created.country).toBeUndefined();
            expect(created.status).toBe(ENUM_SESSION_STATUS.ACTIVE);
        });
    });

    describe('create country', () => {
        const request = (headers: Record<string, string>): any => ({
            hostname: 'h',
            ip: '8.8.8.8',
            protocol: 'https',
            originalUrl: '/x',
            method: 'POST',
            headers,
        });

        it('takes the country from the Cloudflare cf-ipcountry header', async () => {
            await build().create(request({ 'cf-ipcountry': 'vn' }), {
                user: 'u1',
            } as any);

            expect(mockRepo.create.mock.calls[0][0].country).toBe('VN');
        });

        it.each(['XX', 'T1', 'A1', 'A2', 'nope'])(
            'leaves the country empty for %s',
            async code => {
                await build().create(request({ 'cf-ipcountry': code }), {
                    user: 'u1',
                } as any);

                expect(
                    mockRepo.create.mock.calls[0][0].country
                ).toBeUndefined();
            }
        );

        it('stamps the country on impersonation sessions too', async () => {
            await build().createImpersonation(
                request({ 'cf-ipcountry': 'SG' }),
                { user: 'u2', impersonatedBy: 'admin-1' }
            );

            expect(mockRepo.create.mock.calls[0][0].country).toBe('SG');
        });
    });

    describe('getTotalByUser', () => {
        it('counts with the same filter the list used', async () => {
            await build().getTotalByUser('u1', { impersonatedBy: null });

            expect(mockRepo.getTotal).toHaveBeenCalledWith(
                { user: 'u1', impersonatedBy: null },
                undefined
            );
        });
    });

    describe('createImpersonation', () => {
        it('creates an ACTIVE session flagged with impersonatedBy and a token-length horizon (rolling) ', async () => {
            const service = build();
            mockDate.forward.mockReturnValueOnce(
                new Date('2026-07-07T12:10:00.000Z')
            );
            const request: any = {
                hostname: 'h',
                ip: '8.8.8.8',
                protocol: 'https',
                originalUrl: '/v1/user/impersonate/u2',
                method: 'POST',
                headers: {},
            };

            await service.createImpersonation(request, {
                user: 'u2',
                impersonatedBy: 'admin-1',
            });

            const created = mockRepo.create.mock.calls[0][0];
            expect(created.impersonatedBy).toBe('admin-1');
            expect(created.status).toBe(ENUM_SESSION_STATUS.ACTIVE);
            expect(created.expiredAt).toEqual(
                new Date('2026-07-07T12:10:00.000Z')
            );
            // forward() called with the per-token TTL (600s here): the horizon
            // rolls forward on each renewal, the absolute cap is enforced
            // separately from createdAt. Not the refresh-token TTL (3600s).
            const [, durationArg] = mockDate.forward.mock.calls[0] as any[];
            expect(durationArg.as('seconds')).toBe(600);
        });
    });

    describe('setLoginSession with overrideTtlMs', () => {
        it('uses the override TTL when provided', async () => {
            const service = build();

            await service.setLoginSession(
                { id: 'u2' } as any,
                { id: 's2' } as any,
                600_000
            );

            const [, , ttl] = mockCache.set.mock.calls[0] as any[];
            expect(ttl).toBe(600_000);
        });
    });

    describe('endImpersonation', () => {
        const row = { user: { id: 'u1' }, impersonatedBy: 'admin-1' };

        it('revokes, audits in the same transaction and clears the login key when the UPDATE flips a row', async () => {
            nativeUpdate.mockResolvedValueOnce(1);
            findOneOrFail.mockResolvedValueOnce(row);

            await expect(
                build().endImpersonation('s1', 'manual')
            ).resolves.toBe(true);

            const [, filter, update] = nativeUpdate.mock.calls[0];
            expect(filter).toMatchObject({ id: 's1', status: 'ACTIVE' });
            expect(update).toMatchObject({ status: 'REVOKED' });
            expect(createByAdmin).toHaveBeenCalledWith(
                { id: 'u1' },
                'admin-1',
                expect.objectContaining({
                    action: 'impersonate_end',
                    metadata: { session: 's1', reason: 'manual' },
                }),
                { em: tem }
            );
            expect(mockCache.del).toHaveBeenCalled();
        });

        it('records the reason it was given', async () => {
            nativeUpdate.mockResolvedValueOnce(1);
            findOneOrFail.mockResolvedValueOnce(row);

            await build().endImpersonation('s1', 'ineligible');

            expect(createByAdmin).toHaveBeenCalledWith(
                expect.anything(),
                'admin-1',
                expect.objectContaining({
                    metadata: { session: 's1', reason: 'ineligible' },
                }),
                expect.anything()
            );
        });

        it('returns false and audits nothing when the session was no longer ACTIVE', async () => {
            nativeUpdate.mockResolvedValueOnce(0);

            await expect(
                build().endImpersonation('s1', 'manual')
            ).resolves.toBe(false);
            expect(createByAdmin).not.toHaveBeenCalled();
        });

        it('lets an audit failure roll the transaction back instead of ending an unlogged session', async () => {
            nativeUpdate.mockResolvedValueOnce(1);
            findOneOrFail.mockResolvedValueOnce(row);
            createByAdmin.mockRejectedValueOnce(new Error('audit down'));

            await expect(
                build().endImpersonation('s1', 'manual')
            ).rejects.toThrow('audit down');
        });
    });

    describe('extendImpersonation', () => {
        it('moves the expiry only for a still-ACTIVE session', async () => {
            nativeUpdate.mockResolvedValueOnce(1);
            const at = new Date('2026-10-07T10:10:00Z');

            await expect(build().extendImpersonation('s1', at)).resolves.toBe(
                true
            );

            const [, filter, update] = nativeUpdate.mock.calls[0];
            expect(filter).toEqual({ id: 's1', status: 'ACTIVE' });
            expect(update).toEqual({ expiredAt: at });
        });

        it('reports false when the session was revoked meanwhile', async () => {
            nativeUpdate.mockResolvedValueOnce(0);

            await expect(
                build().extendImpersonation('s1', new Date())
            ).resolves.toBe(false);
        });
    });

    describe('impersonation sessions ended by other routes are audited too', () => {
        it('updateRevoke (user / admin revoke) audits impersonate_end as "revoked"', async () => {
            await build().updateRevoke({
                id: 's1',
                user: { id: 'u1' },
                impersonatedBy: 'admin-1',
            } as any);

            expect(createByAdmin).toHaveBeenCalledWith(
                { id: 'u1' },
                'admin-1',
                expect.objectContaining({
                    metadata: { session: 's1', reason: 'revoked' },
                }),
                undefined
            );
        });

        it('updateRevoke does not audit a normal session', async () => {
            await build().updateRevoke({
                id: 's1',
                user: { id: 'u1' },
            } as any);

            expect(createByAdmin).not.toHaveBeenCalled();
        });

        it('a failing audit write never blocks the revoke itself', async () => {
            createByAdmin.mockRejectedValueOnce(new Error('audit down'));

            await expect(
                build().updateRevoke({
                    id: 's1',
                    user: { id: 'u1' },
                    impersonatedBy: 'admin-1',
                } as any)
            ).resolves.toBeDefined();
        });

        it('updateManyRevokeByUser (password change, delete account, revoke all) audits only the ACTIVE impersonation sessions it flips', async () => {
            mockRepo.find.mockResolvedValueOnce([
                { id: 'a', status: 'ACTIVE', impersonatedBy: 'admin-1' },
                { id: 'b', status: 'ACTIVE' },
                { id: 'c', status: 'REVOKED', impersonatedBy: 'admin-2' },
            ] as never);

            await build().updateManyRevokeByUser('u1');

            expect(createByAdmin).toHaveBeenCalledTimes(1);
            expect(createByAdmin).toHaveBeenCalledWith(
                { id: 'u1' },
                'admin-1',
                expect.objectContaining({
                    metadata: { session: 'a', reason: 'revoked' },
                }),
                undefined
            );
        });
    });

    describe('touchLastActive', () => {
        it('writes lastActiveAt when the throttle cache is cold', async () => {
            const service = build();

            await service.touchLastActive('s1');

            expect(nativeUpdate).toHaveBeenCalledTimes(1);
            const [, filter, data] = nativeUpdate.mock.calls[0];
            expect(filter).toEqual({ id: 's1' });
            expect(data.lastActiveAt).toBe(fixedNow);
        });

        it("also stamps the user's lastSeenAt when the user is given", async () => {
            const service = build();

            await service.touchLastActive('s1', 'u1');

            expect(nativeUpdate).toHaveBeenCalledTimes(2);
            const [entity, filter, data] = nativeUpdate.mock.calls[1];
            expect(entity).toBe(UserEntity);
            expect(filter).toEqual({ id: 'u1' });
            expect(data).toEqual({ lastSeenAt: fixedNow });
        });

        it('writes once per throttle window, with no Redis commands', async () => {
            const service = build();

            await service.touchLastActive('s1');
            await service.touchLastActive('s1');

            expect(nativeUpdate).toHaveBeenCalledTimes(1);
            expect(mockCache.get).not.toHaveBeenCalled();
            expect(mockCache.set).not.toHaveBeenCalled();
        });

        it('never throws (fire-and-forget safe) when the update fails', async () => {
            nativeUpdate.mockRejectedValueOnce(new Error('db down'));
            const service = build();
            await expect(
                service.touchLastActive('s1')
            ).resolves.toBeUndefined();
        });
    });

    // Without the row check, a Redis outage logged out everyone who signed in
    // before it, once this instance's 30 s memory of their session ran out.
    describe('findLoginSession', () => {
        const key = 'x:x:s1';

        it('answers from the cache key when it is there', async () => {
            mockCache.get.mockResolvedValueOnce({ user: 'u1' } as any);
            const service = build();

            await expect(service.findLoginSession('s1')).resolves.toEqual({
                user: 'u1',
            });
            expect(mockRepo.findOne).not.toHaveBeenCalled();
        });

        it('treats a missing key as logged out while Redis is up', async () => {
            const service = build();

            await expect(service.findLoginSession('s1')).resolves.toBe(
                undefined
            );
            expect(mockRepo.findOne).not.toHaveBeenCalled();
        });

        it('while the cache is failing, keeps an ACTIVE, unexpired session row signed in without writing the key back', async () => {
            mockRepo.findOne.mockResolvedValueOnce({
                id: 's1',
                user: { id: 'u1' },
                expiredAt: new Date(fixedNow.getTime() + 60_000),
            });
            const service = build(redisFailover(false));

            await expect(service.findLoginSession('s1')).resolves.toEqual({
                user: 'u1',
            });
            expect(mockRepo.findOne).toHaveBeenCalledWith({
                id: 's1',
                status: ENUM_SESSION_STATUS.ACTIVE,
                expiredAt: { $gt: fixedNow },
            });
            expect(mockCache.set).not.toHaveBeenCalled();
        });

        it('while the cache is failing, stays logged out when there is no active row (revoked or expired)', async () => {
            mockRepo.findOne.mockResolvedValueOnce(null);
            const service = build(redisFailover(false));

            await expect(service.findLoginSession('s1')).resolves.toBe(
                undefined
            );
            expect(mockCache.set).not.toHaveBeenCalled();
        });

        it('while the cache is failing, a single revoke logs the session out', async () => {
            const service = build(redisFailover(false));
            const row: any = {
                id: 's1',
                user: { id: 'u1' },
                status: ENUM_SESSION_STATUS.ACTIVE,
            };

            await service.updateRevoke(row);
            mockRepo.findOne.mockResolvedValueOnce(null);

            expect(row.status).toBe(ENUM_SESSION_STATUS.REVOKED);
            await expect(service.findLoginSession('s1')).resolves.toBe(
                undefined
            );
        });

        // Revoke-all deletes keys, then flips rows inside the caller's
        // transaction. A lookup between the two still reads ACTIVE; it must
        // not re-create the key, or the session outlives its commit.
        it('while the cache is failing, a lookup during an uncommitted revoke-all does not bring the session back after the commit', async () => {
            const service = build(redisFailover(false));
            mockRepo.find.mockResolvedValueOnce([
                { id: 's1', status: ENUM_SESSION_STATUS.ACTIVE },
            ] as any);
            mockRepo.updateMany.mockImplementationOnce(async () => {
                mockRepo.findOne.mockResolvedValueOnce({
                    id: 's1',
                    user: { id: 'u1' },
                    expiredAt: new Date(fixedNow.getTime() + 60_000),
                });
                await expect(service.findLoginSession('s1')).resolves.toEqual({
                    user: 'u1',
                });
                return [{}] as any;
            });

            await service.updateManyRevokeByUser('u1', { em: {} as any });
            mockRepo.findOne.mockResolvedValueOnce(null);

            expect(mockCache.del).toHaveBeenCalledWith('x:x:s1');
            expect(mockCache.set).not.toHaveBeenCalled();
            await expect(service.findLoginSession('s1')).resolves.toBe(
                undefined
            );
        });
    });

    describe('isLoginSessionActive', () => {
        it('asks Redis once, then answers from memory', async () => {
            mockCache.get.mockResolvedValueOnce({ user: 'u1' } as any);
            const service = build();

            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                true
            );
            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                true
            );

            expect(mockCache.get).toHaveBeenCalledTimes(1);
        });

        it('does not remember a missing session', async () => {
            const service = build();

            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                false
            );
            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                false
            );

            expect(mockCache.get).toHaveBeenCalledTimes(2);
        });

        it('forgets the session on this instance when it is deleted', async () => {
            mockCache.get.mockResolvedValueOnce({ user: 'u1' } as any);
            const service = build();
            await service.isLoginSessionActive('s1');

            await service.deleteLoginSession('s1');

            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                false
            );
        });

        it('forgets every session on this instance on reset', async () => {
            mockCache.get.mockResolvedValueOnce({ user: 'u1' } as any);
            const service = build();
            await service.isLoginSessionActive('s1');

            await service.resetLoginSession();

            await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                false
            );
        });

        // A revoke on another instance only evicts its own memory, so this
        // instance must go back to Redis once the window ends.
        it('asks Redis again after the window, so a revoke elsewhere is picked up', async () => {
            jest.useFakeTimers();
            try {
                mockCache.get
                    .mockResolvedValueOnce({ user: 'u1' } as any)
                    .mockResolvedValueOnce(undefined);
                const service = build();

                await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                    true
                );
                jest.advanceTimersByTime(SESSION_LOGIN_CACHE_TTL_MS - 1);
                await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                    true
                );
                jest.advanceTimersByTime(1);
                await expect(service.isLoginSessionActive('s1')).resolves.toBe(
                    false
                );

                expect(mockCache.get).toHaveBeenCalledTimes(2);
            } finally {
                jest.useRealTimers();
            }
        });
    });

    describe('mapAdminList', () => {
        it('maps entities to the nested-user admin DTO', () => {
            const service = build();
            const result = service.mapAdminList([
                {
                    id: 'sess-1',
                    status: ENUM_SESSION_STATUS.ACTIVE,
                    user: { id: 'u1', email: 'a@b.co', name: 'Al' },
                    ip: '1.1.1.1',
                    country: 'US',
                } as any,
            ]);
            expect(result).toHaveLength(1);
            expect(result[0].user).toEqual(
                expect.objectContaining({ id: 'u1', email: 'a@b.co' })
            );
            expect(result[0].country).toBe('US');
        });

        it('does not leak sensitive user fields (password/salt)', () => {
            const service = build();
            const result = service.mapAdminList([
                {
                    id: 'sess-1',
                    status: ENUM_SESSION_STATUS.ACTIVE,
                    user: {
                        id: 'u1',
                        email: 'a@b.co',
                        name: 'Al',
                        password: 'HASH',
                        salt: 'SALT',
                    },
                    ip: '1.1.1.1',
                } as any,
            ]);
            expect(result[0].user).not.toHaveProperty('password');
            expect(result[0].user).not.toHaveProperty('salt');
        });
    });

    describe('login session tasks', () => {
        it('writes login cache without scheduling a revocation task', async () => {
            const service = build();
            const session = {
                id: '550e8400-e29b-41d4-a716-446655440000',
                createdAt: new Date('2026-07-07T12:00:00.000Z'),
            };

            await service.setLoginSession({ id: 'u1' } as any, session as any);

            // cache-manager v6 `set(key, value, ttl)` takes milliseconds, while
            // refreshTokenExpiration (auth.jwt.refreshToken.expirationTime) is
            // stored in seconds — passing the raw seconds value expired the
            // login session ~1000x too early (a 7-day refresh window collapsed
            // to ~10 minutes), silently logging every user out once the access
            // strategy started checking this key.
            expect(mockCache.set).toHaveBeenCalledWith(
                'x:x:550e8400-e29b-41d4-a716-446655440000',
                { user: 'u1' },
                3600 * 1000
            );
            expect(mockCloudTasksClient.enqueue).not.toHaveBeenCalled();
        });

        it('deletes only the cache key without touching Cloud Tasks', async () => {
            const service = build();
            const sessionId = '550e8400-e29b-41d4-a716-446655440000';

            await service.deleteLoginSession(sessionId);

            expect(mockCache.del).toHaveBeenCalledWith(
                'x:x:550e8400-e29b-41d4-a716-446655440000'
            );
            expect(mockCloudTasksClient.deleteTask).not.toHaveBeenCalled();
        });
    });

    describe('processDeleteLoginSession', () => {
        it('throws the localized missing-session error', async () => {
            mockRepo.findOneById.mockResolvedValueOnce(undefined);
            const service = build();

            await expect(
                service.processDeleteLoginSession(
                    '550e8400-e29b-41d4-a716-446655440000'
                )
            ).rejects.toThrow('session not found');
            expect(mockMessageService.setMessage).toHaveBeenCalledWith(
                'session.error.notFound'
            );
        });

        it('revokes an existing session and persists the update', async () => {
            const session = {
                id: '550e8400-e29b-41d4-a716-446655440000',
                status: ENUM_SESSION_STATUS.ACTIVE,
                revokeAt: undefined,
            };
            mockRepo.findOneById.mockResolvedValueOnce(session);
            const service = build();

            await service.processDeleteLoginSession(session.id);

            expect(session.status).toBe(ENUM_SESSION_STATUS.REVOKED);
            expect(session.revokeAt).toBe(fixedNow);
            expect(persist).toHaveBeenCalledWith(session);
            expect(flush).toHaveBeenCalledTimes(1);
        });
    });

    describe('anonymizeByUser', () => {
        // Account deletion: session rows stay (they back the audit trail),
        // the network identifiers do not. ip is NOT NULL.
        it('clears the IP addresses, user agents and forwarding headers of every session', async () => {
            const options = { em: { tx: true } } as any;

            await build().anonymizeByUser('u1', options);

            expect(mockRepo.updateManyRaw).toHaveBeenCalledWith(
                { user: 'u1' },
                {
                    ip: '0.0.0.0',
                    userAgent: null,
                    xForwardedFor: null,
                    xForwardedHost: null,
                    country: null,
                },
                options
            );
        });
    });

    describe('updateManyRevokeByUser', () => {
        it('scopes the update to ACTIVE sessions only, so already-revoked rows keep their revokeAt', async () => {
            const service = build();

            await service.updateManyRevokeByUser('u1');

            expect(mockRepo.updateMany).toHaveBeenCalledWith(
                { user: 'u1', status: ENUM_SESSION_STATUS.ACTIVE },
                { status: ENUM_SESSION_STATUS.REVOKED, revokeAt: fixedNow },
                undefined
            );
        });

        it('keeps the given session when revoking the others', async () => {
            const service = build();

            await service.updateManyRevokeByUser('u1', undefined, 'keep');

            expect(mockRepo.find).toHaveBeenCalledWith(
                { user: 'u1', id: { $ne: 'keep' } },
                undefined
            );
            expect(mockRepo.updateMany).toHaveBeenCalledWith(
                {
                    user: 'u1',
                    status: ENUM_SESSION_STATUS.ACTIVE,
                    id: { $ne: 'keep' },
                },
                { status: ENUM_SESSION_STATUS.REVOKED, revokeAt: fixedNow },
                undefined
            );
        });

        it('returns false when nothing was actually revoked', async () => {
            mockRepo.updateMany.mockResolvedValueOnce([]);
            const service = build();

            await expect(service.updateManyRevokeByUser('u1')).resolves.toBe(
                false
            );
        });

        it('returns true when at least one session was revoked', async () => {
            mockRepo.updateMany.mockResolvedValueOnce([{ id: 's1' }]);
            const service = build();

            await expect(service.updateManyRevokeByUser('u1')).resolves.toBe(
                true
            );
        });
    });

    describe('findOneActiveById', () => {
        it('looks up by status, not expiry, so a session still labelled ACTIVE (but not yet swept) is still revocable', async () => {
            const service = build();

            await service.findOneActiveById('s1');

            expect(mockRepo.findOne).toHaveBeenCalledWith(
                { id: 's1', status: ENUM_SESSION_STATUS.ACTIVE },
                undefined
            );
        });
    });

    describe('findOneActiveByIdAndUser', () => {
        it('looks up by status, not expiry, scoped to the owning user', async () => {
            const service = build();

            await service.findOneActiveByIdAndUser('s1', 'u1');

            expect(mockRepo.findOne).toHaveBeenCalledWith(
                { id: 's1', user: 'u1', status: ENUM_SESSION_STATUS.ACTIVE },
                undefined
            );
        });
    });

    describe('mapList with currentSessionId', () => {
        it('marks the signed-in device and no other', () => {
            const service = build();
            const result = service.mapList(
                [
                    { id: 'sess-1', status: ENUM_SESSION_STATUS.ACTIVE },
                    { id: 'sess-2', status: ENUM_SESSION_STATUS.ACTIVE },
                ] as any,
                'sess-2'
            );

            expect(result.map(row => row.isCurrent)).toEqual([false, true]);
        });
    });

    describe('mapAdminList with currentSessionId', () => {
        it('marks the row whose id matches the current session as isCurrent', () => {
            const service = build();
            const result = service.mapAdminList(
                [
                    {
                        id: 'sess-1',
                        status: ENUM_SESSION_STATUS.ACTIVE,
                        user: { id: 'u1', email: 'a@b.co', name: 'Al' },
                    } as any,
                ],
                'sess-1'
            );

            expect(result[0].isCurrent).toBe(true);
        });

        it('does not mark a different session as current', () => {
            const service = build();
            const result = service.mapAdminList(
                [
                    {
                        id: 'sess-1',
                        status: ENUM_SESSION_STATUS.ACTIVE,
                        user: { id: 'u1', email: 'a@b.co', name: 'Al' },
                    } as any,
                ],
                'sess-OTHER'
            );

            expect(result[0].isCurrent).toBe(false);
        });

        it('defaults isCurrent to false when no current session id is given', () => {
            const service = build();
            const result = service.mapAdminList([
                {
                    id: 'sess-1',
                    status: ENUM_SESSION_STATUS.ACTIVE,
                    user: { id: 'u1', email: 'a@b.co', name: 'Al' },
                } as any,
            ]);

            expect(result[0].isCurrent).toBe(false);
        });
    });
});
