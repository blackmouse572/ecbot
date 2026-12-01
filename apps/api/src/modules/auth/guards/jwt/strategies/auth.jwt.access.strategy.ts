import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Algorithm } from 'jsonwebtoken';
import { passportJwtSecret } from 'jwks-rsa';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ENUM_AUTH_STATUS_CODE_ERROR } from 'src/modules/auth/enums/auth.status-code.enum';
import { IAuthJwtAccessTokenPayload } from 'src/modules/auth/interfaces/auth.interface';
import { SessionService } from 'src/modules/session/services/session.service';

@Injectable()
export class AuthJwtAccessStrategy extends PassportStrategy(
    Strategy,
    'jwtAccess'
) {
    constructor(
        private readonly configService: ConfigService,
        private readonly sessionService: SessionService
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderWithScheme(
                configService.get<string>('auth.jwt.prefix')
            ),
            ignoreExpiration: false,
            // passport-jwt only checks the audience and issuer given at the
            // top level; inside jsonWebTokenOptions they were overwritten.
            audience: configService.get<string>('auth.jwt.audience'),
            issuer: configService.get<string>('auth.jwt.issuer'),
            jsonWebTokenOptions: { ignoreNotBefore: true },
            secretOrKeyProvider: passportJwtSecret({
                cache: true,
                rateLimit: true,
                jwksRequestsPerMinute: 5,
                jwksUri: configService.get<string>('auth.jwt.jwksUri'),
            }),
            algorithms: [configService.get<Algorithm>('auth.jwt.algorithm')],
        });
    }

    async validate(
        data: IAuthJwtAccessTokenPayload
    ): Promise<IAuthJwtAccessTokenPayload> {
        // Reject tokens whose session was revoked (logout, admin revoke,
        // password reset) even though the JWT itself is still cryptographically
        // valid and unexpired — the Redis login session is the source of truth,
        // remembered per instance for SESSION_LOGIN_CACHE_TTL_MS.
        if (!(await this.sessionService.isLoginSessionActive(data.session))) {
            throw new UnauthorizedException({
                statusCode: ENUM_AUTH_STATUS_CODE_ERROR.JWT_ACCESS_TOKEN,
                message: 'auth.error.accessTokenUnauthorized',
            });
        }

        // Record session activity without blocking the request (throttled write).
        // An admin impersonating the user does not count as the user being seen.
        // Self-defending catch so this hot path never rejects even if the callee
        // is later refactored to throw.
        void this.sessionService
            .touchLastActive(
                data.session,
                data.impersonatedBy ? undefined : data.user
            )
            .catch(() => undefined);

        return data;
    }
}
