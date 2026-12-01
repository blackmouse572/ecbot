import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { Algorithm } from 'jsonwebtoken';
import { passportJwtSecret } from 'jwks-rsa';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { IAuthJwtRefreshTokenPayload } from 'src/modules/auth/interfaces/auth.interface';

@Injectable()
export class AuthJwtRefreshStrategy extends PassportStrategy(
    Strategy,
    'jwtRefresh'
) {
    constructor(private readonly configService: ConfigService) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([_cookieExtractor()]),
            ignoreExpiration: false,
            // passport-jwt only checks the audience and issuer given at the
            // top level; inside jsonWebTokenOptions they were overwritten.
            audience: configService.get<string>('auth.jwt.audience'),
            issuer: configService.get<string>('auth.jwt.issuer'),
            jsonWebTokenOptions: { ignoreNotBefore: false },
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
        data: IAuthJwtRefreshTokenPayload
    ): Promise<IAuthJwtRefreshTokenPayload> {
        return data;
    }
}

function _cookieExtractor() {
    return (req: Request) => {
        let token: string | null = null;
        if (req && req.cookies) {
            const cookieName = 'refreshToken';
            token = req.cookies?.[cookieName];
        }
        return token;
    };
}
