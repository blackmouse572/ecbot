import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { ApiChannelGuard } from '../../../src/modules/platform/guards/api-channel.guard';
import { ENUM_WORKSPACE_STATUS } from '../../../src/modules/workspace/enums/workspace.enum';

const SECRET = 'channel-secret';

function setup(accountOverrides: Record<string, unknown> | null = {}) {
    const workspace = { id: 'ws-1', status: ENUM_WORKSPACE_STATUS.ACTIVE };
    const account = accountOverrides && {
        type: ENUM_ACCOUNT_TYPE.API_CHANNEL,
        config: {
            callbackUrl: 'https://partner.example.com',
            signingSecret: 'ENCRYPTED',
        },
        workspace,
        ...accountOverrides,
    };
    const accountService = {
        // Like the repository: the workspace is a bare reference unless asked for.
        findOne: jest.fn(async (_find: unknown, options?: any) =>
            account && !options?.populate?.includes('workspace')
                ? { ...account, workspace: { id: 'ws-1' } }
                : account
        ),
        decryptToken: jest.fn().mockReturnValue(SECRET),
    };
    const credentials = {
        findOneByActiveKey: jest
            .fn()
            .mockResolvedValue({ isActive: true, hash: 'H', workspace }),
        createHash: jest.fn(),
        validateHash: jest.fn().mockResolvedValue(true),
    };
    const guard = new ApiChannelGuard(
        { get: () => 'x-api-key' } as any,
        credentials as any,
        { create: () => new Date() } as any,
        accountService as any
    );
    const run = (headers: Record<string, string>, body: unknown) => {
        const request: any = { headers, body };
        return {
            request,
            result: guard.canActivate({
                switchToHttp: () => ({ getRequest: () => request }),
            } as any),
        };
    };
    return { run, accountService, credentials, workspace };
}

const bearer = (secret: string) => ({ authorization: `Bearer ${secret}` });

describe('ApiChannelGuard', () => {
    it("accepts the channel's own secret, with no API key", async () => {
        const { run, workspace, accountService, credentials } = setup();
        const { request, result } = run(bearer(SECRET), { accountKey: 'k' });

        await expect(result).resolves.toBe(true);
        expect(request.__workspace).toBe(workspace);
        expect(accountService.findOne).toHaveBeenCalledWith(
            {
                externalId: 'k',
                type: ENUM_ACCOUNT_TYPE.API_CHANNEL,
                deletedAt: null,
            },
            { populate: ['workspace'] }
        );
        expect(credentials.findOneByActiveKey).not.toHaveBeenCalled();
    });

    it('answers a wrong secret and an unknown channel alike', async () => {
        const wrong = setup().run(bearer('nope'), { accountKey: 'k' });
        const unknown = setup(null).run(bearer(SECRET), { accountKey: 'k' });

        const errors = await Promise.all(
            [wrong, unknown].map(r => r.result.catch(e => e))
        );
        for (const error of errors) {
            expect(error).toBeInstanceOf(UnauthorizedException);
            expect(error.getResponse().message).toBe(
                'apiChannel.error.secretInvalid'
            );
        }
    });

    it.each([undefined, {}, { accountKey: { $ne: null } }])(
        'rejects a body with no usable accountKey without a lookup: %j',
        async body => {
            const { run, accountService } = setup();
            await expect(
                run(bearer(SECRET), body).result
            ).rejects.toBeInstanceOf(UnauthorizedException);
            expect(accountService.findOne).not.toHaveBeenCalled();
        }
    );

    it('rejects a request with neither a secret nor an API key', async () => {
        const { run } = setup();
        await expect(run({}, { accountKey: 'k' }).result).rejects.toMatchObject(
            { response: { message: 'apiChannel.error.secretRequired' } }
        );
    });

    it('does not fall back to the API key when the secret is wrong', async () => {
        const { run, credentials } = setup();
        const headers = { ...bearer('nope'), 'x-api-key': 'k:s' };
        await expect(
            run(headers, { accountKey: 'k' }).result
        ).rejects.toBeInstanceOf(UnauthorizedException);
        expect(credentials.findOneByActiveKey).not.toHaveBeenCalled();
    });

    it('still accepts a workspace API key', async () => {
        const { run, workspace } = setup();
        const { request, result } = run(
            { 'x-api-key': 'k:s' },
            { accountKey: 'k' }
        );
        await expect(result).resolves.toBe(true);
        expect(request.__workspace).toBe(workspace);
    });

    it('rejects a channel whose workspace an admin suspended', async () => {
        const { run } = setup({
            workspace: { id: 'ws-1', status: ENUM_WORKSPACE_STATUS.SUSPENDED },
        });
        await expect(
            run(bearer(SECRET), { accountKey: 'k' }).result
        ).rejects.toBeInstanceOf(ForbiddenException);
    });
});
