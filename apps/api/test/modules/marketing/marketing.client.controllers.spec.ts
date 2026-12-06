import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ClientCredentialGuard } from 'src/modules/client-credential/guards/client-credential.guard';
import { ClientCredentialPolicyGuard } from 'src/modules/client-credential/guards/client-credential.policy.guard';
import { CLIENT_CREDENTIAL_POLICY_ABILITY_META_KEY } from 'src/modules/client-credential/constants/client-credential.constant';
import { FEATURE_FLAG_META_KEY } from 'src/modules/feature-flag/constants/feature-flag.constant';
import { ENUM_FEATURE_FLAG } from 'src/modules/feature-flag/enums/feature-flag.enum';
import { MarketingAudienceClientController } from 'src/modules/marketing/controllers/marketing-audience.client.controller';
import { MarketingOverviewClientController } from 'src/modules/marketing/controllers/marketing-overview.client.controller';
import { MarketingPostClientController } from 'src/modules/marketing/controllers/marketing-post.client.controller';
import { MarketingSendClientController } from 'src/modules/marketing/controllers/marketing-send.client.controller';
import { ENUM_MARKETING_TODO as T } from 'src/modules/marketing/enums/marketing-overview.enum';
import { ENUM_MARKETING_SEND_MODE } from 'src/modules/marketing/enums/marketing-send.enum';
import {
    ENUM_POLICY_ACTION as A,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';

// /client surface of sends, posts, audience preview and Tổng quan: the
// workspace routes' abilities, behind the marketing flag, acting as the
// credential's creator.
describe('Marketing client controllers', () => {
    const workspace = { id: 'ws1', name: 'Lumi' } as WorkspaceEntity;
    const credential = { createdBy: { id: 'creator-1' } } as any;
    const activityService = { createByUserWithWorkspace: jest.fn() };

    beforeEach(() => jest.clearAllMocks());

    it.each([
        [MarketingSendClientController, '/marketing/sends'],
        [MarketingPostClientController, '/marketing/posts'],
        [MarketingAudienceClientController, '/marketing/audiences'],
        [MarketingOverviewClientController, '/marketing/overview'],
    ] as const)('%p is mounted at %s behind the marketing flag', (C, path) => {
        expect(Reflect.getMetadata(PATH_METADATA, C)).toBe(path);
        expect(Reflect.getMetadata(FEATURE_FLAG_META_KEY, C)).toBe(
            ENUM_FEATURE_FLAG.MARKETING
        );
    });

    it.each([
        [MarketingSendClientController, 'create', A.CREATE],
        [MarketingSendClientController, 'draft', A.CREATE],
        [MarketingSendClientController, 'list', A.READ],
        [MarketingSendClientController, 'get', A.READ],
        [MarketingSendClientController, 'update', A.UPDATE],
        [MarketingSendClientController, 'replies', A.READ],
        [MarketingPostClientController, 'create', A.CREATE],
        [MarketingPostClientController, 'variants', A.CREATE],
        [MarketingPostClientController, 'getSuggestSettings', A.READ],
        [MarketingPostClientController, 'updateSuggestSettings', A.UPDATE],
        [MarketingPostClientController, 'list', A.READ],
        [MarketingPostClientController, 'get', A.READ],
        [MarketingPostClientController, 'update', A.UPDATE],
        [MarketingPostClientController, 'retry', A.UPDATE],
        [MarketingPostClientController, 'remove', A.DELETE],
        [MarketingAudienceClientController, 'preview', A.READ],
        [MarketingAudienceClientController, 'customers', A.READ],
        [MarketingOverviewClientController, 'get', A.READ],
    ] as const)(
        '%p.%s is guarded and needs MARKETING %s',
        (C, handler, action) => {
            const method = (C.prototype as any)[handler];
            expect(Reflect.getMetadata(GUARDS_METADATA, method)).toEqual([
                ClientCredentialGuard,
                ClientCredentialPolicyGuard,
            ]);
            expect(
                Reflect.getMetadata(
                    CLIENT_CREDENTIAL_POLICY_ABILITY_META_KEY,
                    method
                )
            ).toEqual([
                { subject: ENUM_POLICY_SUBJECT.MARKETING, action: [action] },
            ]);
        }
    );

    it('starts a send as the creator, splitting the audience out of the body', async () => {
        const sendService = {
            create: jest.fn().mockResolvedValue({
                id: 's1',
                name: 'Nhắc khách',
                mode: ENUM_MARKETING_SEND_MODE.ONCE,
            }),
            mapGet: jest.fn().mockResolvedValue({ id: 's1' }),
        };
        const controller = new MarketingSendClientController(
            sendService as any,
            {} as any,
            {} as any,
            activityService as any
        );

        await expect(
            controller.create(workspace, credential, {
                name: 'Nhắc khách',
                mode: ENUM_MARKETING_SEND_MODE.ONCE,
                text: 'Shop có ưu đãi cho bạn',
                preset: T.ASKED_PRICE,
            } as any)
        ).resolves.toEqual({ data: { id: 's1' } });
        expect(sendService.create).toHaveBeenCalledWith(
            'ws1',
            expect.objectContaining({
                name: 'Nhắc khách',
                text: 'Shop có ưu đãi cho bạn',
                audience: { preset: T.ASKED_PRICE },
            }),
            'creator-1'
        );
        expect(activityService.createByUserWithWorkspace).toHaveBeenCalledWith(
            credential.createdBy,
            workspace,
            expect.objectContaining({
                metadata: {
                    id: 's1',
                    name: 'Nhắc khách',
                    mode: ENUM_MARKETING_SEND_MODE.ONCE,
                },
            })
        );
    });

    it('saves a post with the app defaults, as the creator', async () => {
        const post = { id: 'p1', text: 'Tết', status: 'DRAFT' };
        const postService = {
            update: jest.fn().mockResolvedValue(post),
            mapGet: jest.fn().mockResolvedValue({ id: 'p1' }),
        };
        const controller = new MarketingPostClientController(
            postService as any,
            {} as any,
            {} as any,
            {} as any,
            activityService as any
        );

        await controller.update(workspace, credential, 'p1', {
            text: 'Tết',
            accountIds: ['a1'],
            draft: true,
        });
        expect(postService.update).toHaveBeenCalledWith(
            'p1',
            'ws1',
            {
                text: 'Tết',
                imageUrls: [],
                variants: {},
                accountIds: ['a1'],
                publishAt: null,
                draft: true,
            },
            'creator-1'
        );
        expect(activityService.createByUserWithWorkspace).toHaveBeenCalledWith(
            credential.createdBy,
            workspace,
            expect.objectContaining({
                metadata: expect.objectContaining({ id: 'p1', kind: 'post' }),
            })
        );
    });
});
