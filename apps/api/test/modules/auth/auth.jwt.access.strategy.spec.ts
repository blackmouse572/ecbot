import { UnauthorizedException } from '@nestjs/common';
import { AuthJwtAccessStrategy } from '@app/modules/auth/guards/jwt/strategies/auth.jwt.access.strategy';
import { ENUM_AUTH_STATUS_CODE_ERROR } from '@app/modules/auth/enums/auth.status-code.enum';
import { IAuthJwtAccessTokenPayload } from '@app/modules/auth/interfaces/auth.interface';

describe('AuthJwtAccessStrategy', () => {
    const configValues: Record<string, any> = {
        'auth.jwt.prefix': 'Bearer',
        'auth.jwt.audience': 'audience',
        'auth.jwt.issuer': 'issuer',
        'auth.jwt.jwksUri': 'https://example.com/.well-known/jwks.json',
        'auth.jwt.algorithm': 'ES512',
    };
    const get = jest.fn((key: string) => configValues[key]);
    const configService = { get } as any;

    const isLoginSessionActive = jest.fn();
    const touchLastActive = jest.fn();
    const sessionService = { isLoginSessionActive, touchLastActive } as any;

    const payload: IAuthJwtAccessTokenPayload = {
        loginDate: new Date(),
        loginFrom: 'CREDENTIAL' as any,
        user: 'user-1',
        email: 'user@example.com',
        session: 'session-1',
        role: 'role-1',
        type: 'individual' as any,
    };

    beforeEach(() => {
        get.mockClear();
        isLoginSessionActive.mockReset();
        touchLastActive.mockReset().mockResolvedValue(undefined);
    });

    it('verifies the token audience and issuer', () => {
        const strategy = new AuthJwtAccessStrategy(
            configService,
            sessionService
        );

        // SAFETY: passport-jwt keeps the options it hands jsonwebtoken here.
        const verify = (strategy as unknown as { _verifOpts: object })
            ._verifOpts;

        expect(verify).toMatchObject({
            audience: 'audience',
            issuer: 'issuer',
            ignoreNotBefore: true,
        });
    });

    it('rejects with the access-token unauthorized 401 when the login session was revoked', async () => {
        isLoginSessionActive.mockResolvedValue(false);

        const strategy = new AuthJwtAccessStrategy(
            configService,
            sessionService
        );

        await expect(strategy.validate(payload)).rejects.toMatchObject({
            response: {
                statusCode: ENUM_AUTH_STATUS_CODE_ERROR.JWT_ACCESS_TOKEN,
                message: 'auth.error.accessTokenUnauthorized',
            },
        });
        await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
            UnauthorizedException
        );
        expect(touchLastActive).not.toHaveBeenCalled();
    });

    it('returns the payload and touches last-active when the login session is active', async () => {
        isLoginSessionActive.mockResolvedValue(true);

        const strategy = new AuthJwtAccessStrategy(
            configService,
            sessionService
        );

        await expect(strategy.validate(payload)).resolves.toEqual(payload);
        expect(isLoginSessionActive).toHaveBeenCalledWith('session-1');
        expect(touchLastActive).toHaveBeenCalledWith('session-1', 'user-1');
    });

    it("does not count an admin's impersonation as the user being seen", async () => {
        isLoginSessionActive.mockResolvedValue(true);

        const strategy = new AuthJwtAccessStrategy(
            configService,
            sessionService
        );

        await strategy.validate({ ...payload, impersonatedBy: 'admin-1' });
        expect(touchLastActive).toHaveBeenCalledWith('session-1', undefined);
    });

    it('rejects a payload without a session claim instead of skipping the check', async () => {
        // Every real access token always carries `session` (see
        // AuthService.createPayloadAccessToken) — this guards the case where
        // a payload somehow lacks it: isLoginSessionActive(undefined) resolves
        // falsy, so it must still 401 rather than silently pass through.
        isLoginSessionActive.mockResolvedValue(false);
        const payloadWithoutSession = {
            ...payload,
            session: undefined,
        } as unknown as IAuthJwtAccessTokenPayload;

        const strategy = new AuthJwtAccessStrategy(
            configService,
            sessionService
        );

        await expect(
            strategy.validate(payloadWithoutSession)
        ).rejects.toMatchObject({
            response: {
                statusCode: ENUM_AUTH_STATUS_CODE_ERROR.JWT_ACCESS_TOKEN,
                message: 'auth.error.accessTokenUnauthorized',
            },
        });
        expect(isLoginSessionActive).toHaveBeenCalledWith(undefined);
        expect(touchLastActive).not.toHaveBeenCalled();
    });
});
