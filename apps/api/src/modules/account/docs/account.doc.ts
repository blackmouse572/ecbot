import { AccountChooseTelegramPostChatRequestDto } from '../dtos/request/account.choose-telegram-post-chat.request.dto';
import { AccountChannelQuotaResponseDto } from '../dtos/response/account.channel-quota.response.dto';
import { AccountLinkResponseDto } from '../dtos/response/account.link.response.dto';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { IDocRequestOptions } from '@app/common/doc/interfaces/doc.interface';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from 'src/common/doc/decorators/doc.decorator';
import {
    AccountDocAuth,
    AccountDocParamsId,
    BasedAccountDocParams,
} from '../constants/account.doc.constant';
import { AccountLinkPreviewRequestDto } from '../dtos/request/account.link-preview.request.dto';
import { AccountLinkConfirmRequestDto } from '../dtos/request/account.link-confirm.request.dto';
import { AccountLinkPreviewResponseDto } from '../dtos/response/account.link-preview.response.dto';
import { AccountLinkRequestDto } from '../dtos/request/account.link.request.dto';
import { AccountProvisionApiChannelRequestDto } from '../dtos/request/account.provision-api-channel.request.dto';
import { AccountProvisionApiChannelResponseDto } from '../dtos/response/account.provision-api-channel.response.dto';
import { AccountProvisionWebsiteWidgetRequestDto } from '../dtos/request/account.provision-website-widget.request.dto';
import { AccountProvisionWebsiteWidgetResponseDto } from '../dtos/response/account.provision-website-widget.response.dto';
import { AccountUpdateCallbackUrlRequestDto } from '../dtos/request/account.update-callback-url.request.dto';
import { AccountUpdateCallbackUrlResponseDto } from '../dtos/response/account.update-callback-url.response.dto';
import { AccountUpdateRepliesPausedRequestDto } from '../dtos/request/account.update-replies-paused.request.dto';
import { AccountUpdateAllowedOriginsRequestDto } from '../dtos/request/account.update-allowed-origins.request.dto';
import { AccountUpdateAllowedOriginsResponseDto } from '../dtos/response/account.update-allowed-origins.response.dto';
import { AccountGetDetailResponseDto } from '../dtos/response/account.detail.response.dto';
import { AccountListResponseDto } from '../dtos/response/account.list.response.dto';
import { ENUM_ACCOUNT_STATUS } from '../enums/account.enum';
import { AccountProvisionWechatRequestDto } from '../dtos/request/account.provision-wechat.request.dto';
import { AccountProvisionKakaoRequestDto } from '../dtos/request/account.provision-kakao.request.dto';
import { AccountWechatServerConfigResponseDto } from '../dtos/response/account.wechat-server-config.response.dto';
import { AccountWechatSetupResponseDto } from '../dtos/response/account.wechat-setup.response.dto';
import { AccountKakaoSkillResponseDto } from '../dtos/response/account.kakao-skill.response.dto';

// Both list endpoints are workspace-scoped and take the same filters.
const LIST_FILTERS = [
    { name: 'status', required: false, enum: ENUM_ACCOUNT_STATUS },
    { name: 'account', required: false, type: 'string' },
    { name: 'chatbot', required: false, type: 'string' },
];

const LIST_REQUEST: IDocRequestOptions = {
    params: [...WorkspaceDocParamsId],
    queries: LIST_FILTERS,
};

/** The two list endpoints differ only in their summary. */
function listDoc(summary: string): MethodDecorator {
    return applyDecorators(
        Doc({ summary }),
        DocRequest(LIST_REQUEST),
        DocAuth(AccountDocAuth),
        DocResponsePaging<AccountListResponseDto>('account.list', {
            dto: AccountListResponseDto,
        })
    );
}

export function AccountListDoc(): MethodDecorator {
    return listDoc('get all of accounts');
}

export function AccountListUnlinkedDoc(): MethodDecorator {
    return listDoc('get the accounts no chatbot has claimed yet');
}

export function AccountChannelQuotaDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: "get the workspace's channels against its plan limit",
        }),
        DocRequest({ params: BasedAccountDocParams }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse<AccountChannelQuotaResponseDto>('account.channelQuota', {
            dto: AccountChannelQuotaResponseDto,
        })
    );
}

export function AccountGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get detail of account',
        }),
        DocRequest({
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocResponse<AccountGetDetailResponseDto>('account.get', {
            dto: AccountGetDetailResponseDto,
        })
    );
}

export function DeleteSyncAccountDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'delete sync account',
        }),
        DocRequest({ params: AccountDocParamsId }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse<Promise<boolean>>('account.deleteSync')
    );
}

export function AccountLinkDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'link an account',
            description:
                'Links the login and the Pages it manages. Anything another workspace already owns stays there: the request still succeeds, the free Pages connect, and the skipped accounts come back under `skippedPages` with the owning workspace name when the user belongs to it (its id is never exposed). When the login itself already belongs to another workspace, `id` is empty because no row was created here.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountLinkRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.link', { dto: AccountLinkResponseDto })
    );
}

export function AccountLinkPreviewDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'list the channels a login offers, without connecting',
            description:
                'For logins that bring several channels (Facebook Pages, WhatsApp numbers). Exchanges the code and returns every channel with its state, plus the channels the plan still allows. Nothing is connected: pass `selectionId` and the picked ids to the confirm call within 15 minutes.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountLinkPreviewRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.linkPreview', {
            dto: AccountLinkPreviewResponseDto,
        })
    );
}

export function AccountLinkConfirmDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'connect the picked channels of a previewed login',
            description:
                'Connects only the picked channels (Facebook webhooks are subscribed only for them), plus channels already in this workspace so their tokens refresh. Picks another workspace has are dropped; picks past the plan limit come back under `skippedPages` with reason PLAN_LIMIT, except the first WhatsApp number, which stands in for the login: when no channel is left for it the confirm fails 422. Fails 400 when nothing can be connected.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountLinkConfirmRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.linkConfirm', { dto: AccountLinkResponseDto })
    );
}

export function AccountProvisionApiChannelDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'provision an API channel account (secret shown once)',
            description:
                'Create an API channel and mint its callback signing secret. The secret is stored encrypted and is never readable again — rotate to replace a lost one.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountProvisionApiChannelRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.provisionApiChannel', {
            dto: AccountProvisionApiChannelResponseDto,
        })
    );
}

export function AccountRotateApiChannelSecretDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'rotate an API channel signing secret (shown once)',
            description:
                'Mint a new callback signing secret. The account key and callback URL are unchanged; signatures made with the previous secret stop verifying immediately.',
        }),
        DocRequest({ params: BasedAccountDocParams }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.rotateApiChannelSecret', {
            dto: AccountProvisionApiChannelResponseDto,
        })
    );
}

export function AccountUpdateCallbackUrlDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update an API channel callback URL',
            description:
                'Change where bot replies are POSTed. The account key and signing secret are unchanged.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountUpdateCallbackUrlRequestDto,
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.updateCallbackUrl', {
            dto: AccountUpdateCallbackUrlResponseDto,
        })
    );
}

export function AccountUpdateAllowedOriginsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update a website widget allowed origins',
            description:
                'Replace the sites allowed to embed this widget. The widget key is unchanged.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountUpdateAllowedOriginsRequestDto,
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.updateAllowedOrigins', {
            dto: AccountUpdateAllowedOriginsResponseDto,
        })
    );
}

export function AccountUpdateRepliesPausedDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'pause or resume bot replies on a channel',
            description:
                'While paused, messages on this channel still arrive in the inbox but the bot sends no reply, greeting or follow-up.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountUpdateRepliesPausedRequestDto,
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.updateRepliesPaused', {
            dto: AccountGetDetailResponseDto,
        })
    );
}

export function AccountChooseTelegramPostChatDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'choose the Telegram channel a bot posts in',
            description:
                'Pick one of telegramPostChats. The bot posts Bài đăng there.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountChooseTelegramPostChatRequestDto,
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.chooseTelegramPostChat', {
            dto: AccountGetDetailResponseDto,
        })
    );
}

export function AccountProvisionWebsiteWidgetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'provision a website widget account',
            description:
                'Create an embeddable chat widget and its public key. The key is not a secret — it ships in the embed snippet; the allowlist is what restricts where it renders.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountProvisionWebsiteWidgetRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.provisionWebsiteWidget', {
            dto: AccountProvisionWebsiteWidgetResponseDto,
        })
    );
}

export function AccountBatchDeleteSyncDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'unlink several accounts',
            description:
                'Unlink every account in `ids`. Each id is processed independently, so the response reports which ones succeeded and which ones failed.',
        }),
        DocRequest({
            dto: BatchIdsRequestDto,
            params: [...WorkspaceDocParamsId],
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse<BatchResultResponseDto>('account.batchDeleteSync', {
            dto: BatchResultResponseDto,
        })
    );
}

export function AccountWechatSetupDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'get what a WeChat Official Account needs before connecting',
            description:
                'The IP addresses the shop adds to its Official Account whitelist, without which the connect check fails.',
        }),
        DocRequest({ params: BasedAccountDocParams }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.wechatSetup', {
            dto: AccountWechatSetupResponseDto,
        })
    );
}

export function AccountProvisionWechatDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'connect a WeChat Official Account',
            description:
                'Check the AppID and AppSecret with WeChat, store them, and return the server settings (URL, Token) the shop saves in the Official Account. Reconnecting the same AppID keeps its Token.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountProvisionWechatRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.provisionWechat', {
            dto: AccountWechatServerConfigResponseDto,
        })
    );
}

export function AccountWechatServerConfigDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get the server settings of a WeChat channel',
        }),
        DocRequest({ params: AccountDocParamsId }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.wechatServerConfig', {
            dto: AccountWechatServerConfigResponseDto,
        })
    );
}

export function AccountProvisionKakaoDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'create a KakaoTalk channel',
            description:
                'Create a KakaoTalk channel and return the skill URL the shop pastes into Kakao i Open Builder.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountProvisionKakaoRequestDto,
            params: BasedAccountDocParams,
        }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.provisionKakao', {
            dto: AccountKakaoSkillResponseDto,
        })
    );
}

export function AccountKakaoSkillDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get the skill URL of a KakaoTalk channel',
        }),
        DocRequest({ params: AccountDocParamsId }),
        DocAuth(AccountDocAuth),
        DocGuard({ policy: true }),
        DocResponse('account.kakaoSkill', {
            dto: AccountKakaoSkillResponseDto,
        })
    );
}
