import {
    ExceptionFilter,
    Catch,
    ArgumentsHost,
    HttpException,
    HttpStatus,
    InternalServerErrorException,
    Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { HttpArgumentsHost } from '@nestjs/common/interfaces';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { IAppException } from 'src/app/interfaces/app.interface';
import { HelperDateService } from 'src/common/helper/services/helper.date.service';
import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';
import { IMessageOptionsProperties } from 'src/common/message/interfaces/message.interface';
import { MessageService } from 'src/common/message/services/message.service';
import { IRequestApp } from 'src/common/request/interfaces/request.interface';
import { ResponseMetadataDto } from 'src/common/response/dtos/response.dto';
import {
    captureProviderFailure,
    describeProviderFailure,
} from 'src/app/utils/provider-failure.util';

/** Structured log event written for every 4xx and provider failure. */
export const HTTP_ERROR_EVENT = 'http.error';

@Catch(HttpException)
export class AppHttpFilter implements ExceptionFilter {
    private readonly logger = new Logger(AppHttpFilter.name);

    private readonly globalPrefix: string;
    private readonly docPrefix: string;

    constructor(
        private readonly messageService: MessageService,
        private readonly configService: ConfigService,
        private readonly helperDateService: HelperDateService
    ) {
        this.globalPrefix = this.configService.get<string>('app.globalPrefix');
        this.docPrefix = this.configService.get<string>('doc.prefix');
    }

    async catch(exception: HttpException, host: ArgumentsHost): Promise<void> {
        const ctx: HttpArgumentsHost = host.switchToHttp();
        const response: Response = ctx.getResponse<Response>();
        const request: IRequestApp = ctx.getRequest<IRequestApp>();

        if (
            !request.path.startsWith(this.globalPrefix) &&
            !request.path.startsWith(this.docPrefix)
        ) {
            response.redirect(
                HttpStatus.PERMANENT_REDIRECT,
                `${this.globalPrefix}/public/hello`
            );

            return;
        }

        // set default
        let statusHttp: HttpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
        let messagePath = `http.${statusHttp}`;
        let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        let messageProperties: IMessageOptionsProperties;
        let data: Record<string, any>;

        // metadata
        const today = this.helperDateService.create();
        const xLanguage: string =
            request.__language ??
            this.configService.get<ENUM_MESSAGE_LANGUAGE>('message.language');
        const xTimestamp = this.helperDateService.getTimestamp(today);
        const xTimezone = this.helperDateService.getZone(today);
        const xVersion =
            request.__version ??
            this.configService.get<string>('app.urlVersion.version');
        const xRepoVersion = this.configService.get<string>('app.version');
        let metadata: ResponseMetadataDto = {
            language: xLanguage,
            timestamp: xTimestamp,
            timezone: xTimezone,
            path: request.path,
            version: xVersion,
            repoVersion: xRepoVersion,
        };

        // Restructure
        const responseException = exception.getResponse();
        statusHttp = exception.getStatus();
        messagePath = `http.${statusHttp}`;
        statusCode = exception.getStatus();

        if (this.isErrorException(responseException)) {
            const { _metadata } = responseException;

            statusCode = responseException.statusCode;
            messagePath = responseException.message;
            data = responseException.data;
            messageProperties = _metadata?.customProperty?.messageProperties;
            delete _metadata?.customProperty;

            metadata = {
                ...metadata,
                ..._metadata,
            };
        }

        this.report(exception, request, statusHttp, statusCode, messagePath);

        const message: string = this.messageService.setMessage(messagePath, {
            customLanguage: xLanguage,
            properties: messageProperties,
        });

        const responseBody: IAppException = {
            statusCode,
            message,
            _metadata: metadata,
            data,
        };

        response
            .setHeader('x-custom-lang', xLanguage)
            .setHeader('x-timestamp', xTimestamp)
            .setHeader('x-timezone', xTimezone)
            .setHeader('x-version', xVersion)
            .setHeader('x-repo-version', xRepoVersion)
            .status(statusHttp)
            .json(responseBody);

        return;
    }

    /**
     * Logs why a request failed, which Cloud Run's request line never says.
     * Sentry gets only what points at a bug: an outside service rejecting our
     * call (thrown with `{ cause }`), and an explicit 500. Expected answers
     * (plan limits, wrong input, 401/403/404/409) stay in the log.
     */
    private report(
        exception: HttpException,
        request: IRequestApp,
        statusHttp: number,
        statusCode: number,
        messageKey: string
    ): void {
        try {
            const failure = describeProviderFailure(exception.cause);
            if (statusHttp < 400 || (statusHttp >= 500 && !failure)) {
                if (exception instanceof InternalServerErrorException) {
                    Sentry.captureException(exception);
                }
                return;
            }

            const route = request.route?.path ?? request.path;
            const workspace = request.params?.workspace;
            const workspaceId =
                typeof workspace === 'string' ? workspace : undefined;
            this.logger.warn(
                {
                    event: HTTP_ERROR_EVENT,
                    method: request.method,
                    route,
                    status: statusHttp,
                    code: statusCode,
                    message: messageKey,
                    ...(workspaceId && { workspaceId }),
                    ...(failure && { provider: failure }),
                },
                `${request.method} ${route} answered ${statusHttp}: ${messageKey}`
            );
            if (failure)
                captureProviderFailure(failure, { route, workspaceId });
        } catch (error: unknown) {
            this.logger.error(error);
        }
    }

    isErrorException(obj: any): obj is IAppException {
        return typeof obj === 'object'
            ? 'statusCode' in obj && 'message' in obj
            : false;
    }
}
