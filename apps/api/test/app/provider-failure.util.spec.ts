import { UnprocessableEntityException } from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { describeProviderFailure } from '../../src/app/utils/provider-failure.util';

function axiosError(
    url: string,
    response?: { status: number; data: unknown },
    code?: string
): AxiosError {
    const config = {
        method: 'post',
        url,
        data: 'client_secret=SECRET&code=CODE',
        headers: new AxiosHeaders(),
    };
    return new AxiosError(
        'fail',
        code,
        config,
        undefined,
        response && {
            ...response,
            statusText: '',
            headers: {},
            config,
        }
    );
}

describe('describeProviderFailure', () => {
    it('reads the provider answer from the cause of an HttpException', () => {
        const cause = axiosError(
            'https://graph.threads.net/oauth/access_token?client_secret=SECRET',
            {
                status: 400,
                data: {
                    error: {
                        message: 'Invalid redirect_uri',
                        type: 'OAuthException',
                        code: 191,
                        fbtrace_id: 'Atrace',
                    },
                },
            }
        );
        const exception = new UnprocessableEntityException(
            { message: 'threads.error.invalidCredential' },
            { cause }
        );

        expect(describeProviderFailure(exception.cause)).toEqual({
            method: 'POST',
            host: 'graph.threads.net',
            endpoint: '/oauth/access_token',
            status: 400,
            body: JSON.stringify({
                error: {
                    message: 'Invalid redirect_uri',
                    type: 'OAuthException',
                    code: 191,
                    fbtrace_id: 'Atrace',
                },
            }),
        });
    });

    it('never keeps the query string, request body or secrets in the answer', () => {
        const failure = describeProviderFailure(
            axiosError(
                'https://graph.facebook.com/v23.0/me?access_token=TOKEN',
                {
                    status: 400,
                    data: { access_token: 'TOKEN', error: { message: 'bad' } },
                }
            )
        );

        const sent = JSON.stringify(failure);
        expect(sent).not.toContain('TOKEN');
        expect(sent).not.toContain('SECRET');
        expect(sent).not.toContain('CODE');
        expect(failure?.body).toContain('"access_token":"***"');
    });

    it('masks a token echoed inside an error message', () => {
        const token = `EAAG${'a1B2'.repeat(25)}`;
        const failure = describeProviderFailure(
            axiosError('https://graph.facebook.com/v23.0/me', {
                status: 400,
                data: { error: { message: `Malformed token ${token}` } },
            })
        );

        expect(failure?.body).not.toContain(token);
        expect(failure?.body).toContain('Malformed token ***');
    });

    it('replaces ids and Telegram bot tokens in the path', () => {
        expect(
            describeProviderFailure(
                axiosError(
                    'https://graph.facebook.com/v23.0/123456789/subscribed_apps',
                    {
                        status: 403,
                        data: {},
                    }
                )
            )?.endpoint
        ).toBe('/v23.0/:id/subscribed_apps');
        expect(
            describeProviderFailure(
                axiosError('https://api.telegram.org/bot123:ABCsecret/getMe', {
                    status: 500,
                    data: {},
                })
            )?.endpoint
        ).toBe('/bot:token/getMe');
    });

    it('keeps the network code when the provider never answered', () => {
        expect(
            describeProviderFailure(
                axiosError(
                    'https://openapi.zalo.me/v2.0/oa/getoa',
                    undefined,
                    'ETIMEDOUT'
                )
            )
        ).toEqual({
            method: 'POST',
            host: 'openapi.zalo.me',
            endpoint: '/v2.0/oa/getoa',
            code: 'ETIMEDOUT',
        });
    });

    it('cuts a long body', () => {
        const failure = describeProviderFailure(
            axiosError('https://graph.threads.net/me', {
                status: 400,
                data: 'x '.repeat(3000),
            })
        );
        expect(failure?.body?.length).toBe(1001);
    });

    it('returns null when no outside call is involved', () => {
        expect(describeProviderFailure(new Error('boom'))).toBeNull();
        expect(describeProviderFailure(undefined)).toBeNull();
    });
});
