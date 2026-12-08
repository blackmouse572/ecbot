import { AxiosError, AxiosHeaders } from 'axios';
import * as Sentry from '@sentry/nestjs';
import { AppGeneralFilter } from '../../src/app/filters/app.general.filter';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

const filter = new AppGeneralFilter({} as any, {} as any, {} as any, {} as any);

const request = {
    route: { path: '/api/v1/shared/:workspace/account/link' },
    params: { workspace: 'acme-1a2b' },
    __workspace: { id: 'ws-1' },
} as any;

describe('AppGeneralFilter.sendToSentry', () => {
    beforeEach(() => jest.clearAllMocks());

    it("attaches the provider's answer to a raw provider error", () => {
        const config = {
            method: 'get',
            url: 'https://graph.facebook.com/v23.0/me',
            headers: new AxiosHeaders(),
        };
        const error = new AxiosError('fail', 'ERR', config, undefined, {
            status: 400,
            data: { error: { message: 'Session expired', code: 190 } },
            statusText: '',
            headers: {},
            config,
        });

        filter.sendToSentry(error, request);

        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: {
                provider_host: 'graph.facebook.com',
                provider_status: '400',
                route: '/api/v1/shared/:workspace/account/link',
                workspace_id: 'ws-1',
            },
            contexts: {
                provider_response: expect.objectContaining({
                    endpoint: '/v23.0/me',
                    body: expect.stringContaining('Session expired'),
                }),
            },
        });
    });

    it('sends any other error without provider context', () => {
        const error = new Error('boom');

        filter.sendToSentry(error, request);

        expect(Sentry.captureException).toHaveBeenCalledWith(error, undefined);
    });
});
