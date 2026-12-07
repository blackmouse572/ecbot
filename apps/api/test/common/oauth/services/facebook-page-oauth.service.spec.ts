import { BadRequestException } from '@nestjs/common';
import { FacebookPageOAuthService } from '../../../../src/common/oauth/services/facebook-page-oauth.service';

const GRAPH = 'https://graph.facebook.com/v23.0';

function setup() {
    const http = {
        axiosRef: {
            delete: jest.fn().mockResolvedValue({ data: { success: true } }),
            post: jest.fn().mockResolvedValue({ data: { success: true } }),
        },
    };
    const config = {
        get: jest.fn((_key: string, fallback?: string) => fallback),
    };
    // SAFETY: both stubs implement the only members the service calls.
    const service = new FacebookPageOAuthService(http as any, config as any);
    return { service, http };
}

/**
 * Pages are linked through the Facebook login, so this service only covers
 * what happens to a Page channel when it is deleted and brought back: Meta
 * keeps sending a Page's events until our app is removed from it.
 */
describe('FacebookPageOAuthService', () => {
    it('removes our app from the Page on unlink, with the Page token', async () => {
        const { service, http } = setup();

        await service.onUnlink('page-token');

        expect(http.axiosRef.delete).toHaveBeenCalledWith(
            `${GRAPH}/me/subscribed_apps`,
            { params: { access_token: 'page-token' } }
        );
    });

    it('never fails the unlink when Graph refuses', async () => {
        const { service, http } = setup();
        http.axiosRef.delete.mockRejectedValue(new Error('graph down'));

        await expect(service.onUnlink('page-token')).resolves.toBeUndefined();
    });

    it('subscribes the Page again on restore, with the Page fields', async () => {
        const { service, http } = setup();

        await service.onRestore('page-token', 'fb-page-1');

        expect(http.axiosRef.post).toHaveBeenCalledWith(
            `${GRAPH}/fb-page-1/subscribed_apps`,
            null,
            {
                params: {
                    access_token: 'page-token',
                    subscribed_fields: expect.stringContaining('messages'),
                },
            }
        );
    });

    it('fails a restore Graph refuses, so the restore logs it', async () => {
        const { service, http } = setup();
        http.axiosRef.post.mockResolvedValue({ data: { success: false } });

        await expect(
            service.onRestore('page-token', 'fb-page-1')
        ).rejects.toThrow('fb-page-1');
    });

    it('does not link a Page on its own: Pages come with the login', async () => {
        const { service } = setup();

        await expect(service.getTokenAndProfile('code')).rejects.toBeInstanceOf(
            BadRequestException
        );
        await expect(
            service.refreshCredentials('page-token')
        ).rejects.toBeInstanceOf(BadRequestException);
    });
});
