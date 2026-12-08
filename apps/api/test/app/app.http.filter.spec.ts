import {
    ConflictException,
    InternalServerErrorException,
    Logger,
    UnprocessableEntityException,
} from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import * as Sentry from '@sentry/nestjs';
import {
    AppHttpFilter,
    HTTP_ERROR_EVENT,
} from '../../src/app/filters/app.http.filter';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

const ROUTE = '/api/v1/shared/:workspace/account/link';

function makeFilter(): AppHttpFilter {
    const config: Record<string, string> = {
        'app.globalPrefix': '/api',
        'doc.prefix': '/docs',
        'message.language': 'en',
    };
    return new AppHttpFilter(
        { setMessage: (key: string) => key } as any,
        { get: (key: string) => config[key] } as any,
        {
            create: () => new Date(),
            getTimestamp: () => 0,
            getZone: () => 'UTC',
        } as any
    );
}

function makeHost() {
    const response: any = {};
    response.setHeader = jest.fn(() => response);
    response.status = jest.fn(() => response);
    response.json = jest.fn(() => response);
    const request = {
        method: 'POST',
        path: '/api/v1/shared/ws-1/account/link',
        route: { path: ROUTE },
        params: { workspace: 'acme-1a2b' },
        __workspace: { id: 'ws-1' },
    };
    return {
        response,
        host: {
            switchToHttp: () => ({
                getResponse: () => response,
                getRequest: () => request,
            }),
        } as any,
    };
}

const threadsRejection = () => {
    const config = {
        method: 'post',
        url: 'https://graph.threads.net/oauth/access_token',
        headers: new AxiosHeaders(),
    };
    return new AxiosError('fail', 'ERR_BAD_REQUEST', config, undefined, {
        status: 400,
        data: { error: { message: 'Invalid redirect_uri', code: 191 } },
        statusText: '',
        headers: {},
        config,
    });
};

describe('AppHttpFilter reporting', () => {
    let warn: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    });

    afterEach(() => warn.mockRestore());

    it('sends a provider rejection to Sentry with what the provider answered', async () => {
        const { host, response } = makeHost();
        const exception = new UnprocessableEntityException(
            { statusCode: 422, message: 'threads.error.invalidCredential' },
            { cause: threadsRejection() }
        );

        await makeFilter().catch(exception, host);

        expect(response.status).toHaveBeenCalledWith(422);
        expect(Sentry.captureMessage).toHaveBeenCalledWith(
            'Provider 400: POST graph.threads.net/oauth/access_token',
            expect.objectContaining({
                level: 'warning',
                fingerprint: [
                    'provider-failure',
                    'graph.threads.net',
                    '/oauth/access_token',
                    '400',
                    ROUTE,
                ],
                tags: expect.objectContaining({
                    route: ROUTE,
                    workspace_id: 'ws-1',
                }),
                contexts: {
                    provider_response: expect.objectContaining({
                        status: 400,
                        body: expect.stringContaining('Invalid redirect_uri'),
                    }),
                },
            })
        );
    });

    it('logs an expected 4xx with its reason but keeps it out of Sentry', async () => {
        const { host } = makeHost();
        const exception = new UnprocessableEntityException({
            statusCode: 7015,
            message: 'account.error.channelLimitExceeded',
        });

        await makeFilter().catch(exception, host);

        expect(Sentry.captureMessage).not.toHaveBeenCalled();
        expect(Sentry.captureException).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith(
            {
                event: HTTP_ERROR_EVENT,
                method: 'POST',
                route: ROUTE,
                status: 422,
                code: 7015,
                message: 'account.error.channelLimitExceeded',
                workspaceId: 'ws-1',
            },
            `POST ${ROUTE} answered 422: account.error.channelLimitExceeded`
        );
    });

    it('keeps a conflict out of Sentry', async () => {
        const { host } = makeHost();

        await makeFilter().catch(new ConflictException(), host);

        expect(Sentry.captureMessage).not.toHaveBeenCalled();
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    it('sends an explicit 500 to Sentry', async () => {
        const { host } = makeHost();
        const exception = new InternalServerErrorException();

        await makeFilter().catch(exception, host);

        expect(Sentry.captureException).toHaveBeenCalledWith(exception);
    });
});
