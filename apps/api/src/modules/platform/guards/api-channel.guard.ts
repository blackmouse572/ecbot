import { HelperDateService } from '@app/common/helper/services/helper.date.service';
import { IRequestApp } from '@app/common/request/interfaces/request.interface';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { isApiChannelAccount } from '@app/modules/account/interfaces/account-config.interface';
import { AccountService } from '@app/modules/account/services/account.service';
import { ClientCredentialGuard } from '@app/modules/client-credential/guards/client-credential.guard';
import { ClientCredentialService } from '@app/modules/client-credential/services/client-credential.service';
import { ENUM_WORKSPACE_STATUS } from '@app/modules/workspace/enums/workspace.enum';
import { ENUM_WORKSPACE_STATUS_CODE_ERROR } from '@app/modules/workspace/enums/workspace.status-code.enum';
import {
    ExecutionContext,
    ForbiddenException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENUM_API_CHANNEL_STATUS_CODE_ERROR } from '../enums/api-channel.status-code.enum';
import { sameSecret } from '../utils/same-secret.util';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Authenticates a message to an API channel with that channel's own secret
 * (`Authorization: Bearer <signingSecret>`), so the caller needs no workspace
 * API key (ADR-0027). A request that sends `x-api-key` and no bearer secret is
 * checked as a ClientCredential, for callers that predate the channel secret.
 */
@Injectable()
export class ApiChannelGuard extends ClientCredentialGuard {
    constructor(
        configService: ConfigService,
        clientCredentialService: ClientCredentialService,
        helperDateService: HelperDateService,
        private readonly accountService: AccountService
    ) {
        super(configService, clientCredentialService, helperDateService);
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<IRequestApp>();
        const authorization = request.headers.authorization;

        if (!authorization) {
            if (request.headers[this.header.toLowerCase()])
                return super.canActivate(context);
            throw new UnauthorizedException({
                statusCode: ENUM_API_CHANNEL_STATUS_CODE_ERROR.SECRET_REQUIRED,
                message: 'apiChannel.error.secretRequired',
            });
        }

        const secret = BEARER.exec(authorization)?.[1];
        // Guards run before the body is validated, so accountKey can still be
        // an object here, which the query would read as an operator.
        const accountKey: unknown = request.body?.accountKey;
        const account =
            secret && typeof accountKey === 'string' && accountKey
                ? await this.accountService.findOne(
                      {
                          externalId: accountKey,
                          type: ENUM_ACCOUNT_TYPE.API_CHANNEL,
                          deletedAt: null,
                      },
                      // An unloaded workspace has no status, so a suspended
                      // one would pass the check below.
                      { populate: ['workspace'] }
                  )
                : null;

        // One answer for an unknown channel and a wrong secret, so the
        // endpoint doesn't tell a stranger which account keys exist.
        if (
            !account ||
            !isApiChannelAccount(account) ||
            !sameSecret(
                secret,
                this.accountService.decryptToken(account.config.signingSecret)
            )
        ) {
            throw new UnauthorizedException({
                statusCode: ENUM_API_CHANNEL_STATUS_CODE_ERROR.SECRET_INVALID,
                message: 'apiChannel.error.secretInvalid',
            });
        }

        if (account.workspace.status === ENUM_WORKSPACE_STATUS.SUSPENDED) {
            throw new ForbiddenException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.SUSPENDED,
                message: 'workspace.error.suspended',
            });
        }

        // Read via @WorkspacePayload(), as on every /client route.
        request.__workspace = account.workspace;
        return true;
    }
}
