import { PaginationQuery } from '@app/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from '@app/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from '@app/common/response/decorators/response.decorator';
import {
    IResponse,
    IResponsePaging,
} from '@app/common/response/interfaces/response.interface';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import { IAuthJwtAccessTokenPayload } from '@app/modules/auth/interfaces/auth.interface';
import { AwsS3Service } from '@app/modules/aws/services/aws.s3.service';
import {
    ENUM_FILE_MIME_IMAGE,
    EXTENSION_BY_MIME_IMAGE,
} from '@app/common/file/enums/file.enum';
import { FileTypePipe } from '@app/common/file/pipes/file.type.pipe';
import { EmailService } from '@app/modules/email/services/email.service';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { ENUM_USER_STATUS_CODE_ERROR } from '@app/modules/user/enums/user.status-code.enum';
import { UserActiveParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { UserService } from '@app/modules/user/services/user.service';
import {
    Body,
    ConflictException,
    Controller,
    Delete,
    Get,
    Headers,
    Logger,
    NotFoundException,
    Post,
    Put,
    Req,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { IRequestApp } from '@app/common/request/interfaces/request.interface';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import * as multer from 'multer';
import { WORKSPACE_DEFAULT_AVAILABLE_SEARCH } from '../constants/workspace.constant';
import {
    WorkspaceMemberOrOwnerProtected,
    WorkspacePayload,
    WorkspacePolicyAbilityProtected,
} from '../decorators/workspace.decorator';
import {
    WorkspaceInvitationDoc,
    WorkSpaceOwnerCreateDoc,
    WorkSpaceOwnerDeleteDoc,
    WorkSpaceOwnerGetDoc,
    WorkSpaceOwnerGetListDoc,
    WorkspaceOwnerProfileDoc,
    WorkSpaceOwnerUpdateDoc,
} from '../docs/workspace.owner.doc';
import { WorkSpaceCreateRequestDto } from '../dtos/request/workspace.create.request';
import { WorkSpaceInviteMemberRequestDto } from '../dtos/request/workspace.invite-member.request';
import { WorkSpaceUpdateRequestDto } from '../dtos/request/workspace.update.request';
import { WorkspaceGetProfileResponseDto } from '../dtos/response/workspace.get-profile.response';
import { WorkSpaceListResponseDto } from '../dtos/response/workspace.list.response';
import { ENUM_WORKSPACE_STATUS_CODE_ERROR } from '../enums/workspace.status-code.enum';
import { WorkspaceEntity } from '../repository/entities/workspace.entity';
import { WorkspaceMemberService } from '../services/workspace.member.service';
import { WorkspaceOwnerService } from '../services/workspace.owner.service';
import { WorkSpaceGetResponseDto } from '../dtos/response/workspace.get.response';

import { OnboardedEmailService } from '@app/modules/workspace/services/onboarded-email.service';
@ApiTags('modules.owner.workspace')
@Controller({
    version: '1',
    path: 'workspace',
})
export class WorkspaceController {
    private readonly homeUrl: string;

    constructor(
        private readonly userService: UserService,
        private readonly workSpaceService: WorkspaceOwnerService,
        private readonly workspaceMemberService: WorkspaceMemberService,
        private readonly paginationService: PaginationService,
        private readonly emailService: EmailService,
        private readonly activityService: ActivityService,
        private readonly notificationService: NotificationService,
        private readonly awsS3Service: AwsS3Service,
        private readonly configService: ConfigService,
        private readonly onboardedEmail: OnboardedEmailService
    ) {
        // Same pattern as reset-password.service.ts: the emailed invite link
        // must come from configured home.url, not the caller-controlled
        // Origin header (@GetClientOrigin), which let a caller point the
        // link at an attacker-controlled host.
        this.homeUrl = this.configService.get<string>('home.url') ?? '';
    }

    private readonly logger = new Logger();

    @WorkspaceOwnerProfileDoc()
    @Response('user.profile')
    @WorkspaceMemberOrOwnerProtected()
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:workspace/profile')
    async profile(
        @AuthJwtPayload<IAuthJwtAccessTokenPayload>('user', UserActiveParsePipe)
        user: UserEntity,
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<WorkspaceGetProfileResponseDto>> {
        // The owner is also stored as a WorkspaceMember (with the owner role),
        // so resolve the membership for everyone and populate the role so its
        // permissions reach the client. Populate the role's permissions.
        const workspaceMember = await this.workspaceMemberService
            .findOne(
                {
                    workspace: workspace.id,
                    user: user.id,
                },
                { populate: ['role'] }
            )
            .then(this.workspaceMemberService.join);

        const isOwner = this.workSpaceService.checkUserIsOwner(user, workspace);

        // A non-owner with no membership doesn't belong to this workspace.
        if (!workspaceMember && !isOwner) {
            throw new NotFoundException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'workspace.error.notFound',
            });
        }

        const mapped: WorkspaceGetProfileResponseDto = {
            ...this.userService.mapProfile(user),
            isOwner,
            ...(workspaceMember
                ? {
                      workspaceMember:
                          this.workspaceMemberService.mapProfile(
                              workspaceMember
                          ),
                  }
                : {}),
        };
        return { data: mapped };
    }

    private async uploadAvatarImage(
        image: Express.Multer.File,
        userId: string
    ): Promise<string> {
        // Key derives from the FileTypePipe-validated mimetype, never the
        // client-controlled `originalname`.
        const extension =
            EXTENSION_BY_MIME_IMAGE[image.mimetype as ENUM_FILE_MIME_IMAGE] ??
            'jpg';
        const key = `workspace/${userId}/${randomUUID()}.${extension}`;
        const uploaded = await this.awsS3Service.putItem({
            key,
            file: image.buffer,
            size: image.size,
        });
        // The CDN is the public host; completedUrl points at the bucket's S3
        // API host, which is not where an avatar is served.
        return uploaded.cdnUrl ?? uploaded.completedUrl;
    }

    @WorkSpaceOwnerGetListDoc()
    @ResponsePaging('workspace.list')
    @AuthJwtAccessProtected()
    @Get('/list')
    async getListWorkSpace(
        @AuthJwtPayload('user') userId: string,
        @PaginationQuery({
            availableSearch: WORKSPACE_DEFAULT_AVAILABLE_SEARCH,
        })
        { _search, _limit, _offset, _order }: PaginationListDto
    ): Promise<IResponsePaging<WorkSpaceListResponseDto>> {
        const find: Record<string, any> = {
            ..._search,
        };
        const ownedWorkspaces = await this.workSpaceService.getListByOwner(
            userId,
            find,
            {
                paging: {
                    limit: _limit,
                    offset: _offset,
                },
                order: _order,
            }
        );
        // The owner is also stored as a WorkspaceMember, so a workspace can
        // surface in both lists. Drop membered workspaces that are already
        // owned (or soft-deleted) to avoid duplicates.
        const ownedIds = new Set(ownedWorkspaces.map(w => w.id));
        const memberedWorkspaces = await this.workspaceMemberService
            .findAll(
                {
                    user: userId,
                },
                {
                    populate: ['workspace'],
                }
            )
            .then(res =>
                res
                    .map(member => member.workspace)
                    .filter(w => w && !w.deleted && !ownedIds.has(w.id))
            );

        const total: number =
            (await this.workSpaceService.getTotalByOwner(userId)) +
            memberedWorkspaces.length;

        const totalPage: number = this.paginationService.totalPage(
            total,
            _limit
        );

        const mapped = this.workSpaceService.mapList([
            ...ownedWorkspaces,
            ...memberedWorkspaces,
        ]);

        return {
            _pagination: { total, totalPage },
            data: mapped,
        };
    }

    @WorkSpaceOwnerCreateDoc()
    @Response('workspace.create')
    @UserProtected()
    @AuthJwtAccessProtected()
    @Post('/create')
    @UseInterceptors(
        FileInterceptor('image', {
            storage: multer.memoryStorage(),
            limits: {
                fileSize: 5 * 1024 * 1024,
                files: 1,
            },
        })
    )
    @ApiConsumes('multipart/form-data')
    async createWorkSpace(
        @AuthJwtPayload('user') userId: string,
        @Body() body: WorkSpaceCreateRequestDto,
        @UploadedFile(
            new FileTypePipe([
                ENUM_FILE_MIME_IMAGE.JPG,
                ENUM_FILE_MIME_IMAGE.JPEG,
                ENUM_FILE_MIME_IMAGE.PNG,
                ENUM_FILE_MIME_IMAGE.WEBP,
            ])
        )
        image?: Express.Multer.File,
        // Normalized by AppCustomLanguageMiddleware; picks the language the
        // default customer tags are seeded in.
        @Headers('x-custom-lang') language?: string
    ): Promise<IResponse<WorkSpaceGetResponseDto>> {
        const user = await this.userService.findOneById(userId);
        if (!user) {
            throw new NotFoundException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'workspace.error.notFound',
            });
        }

        // An owner may have multiple workspaces. Slug uniqueness is still
        // enforced at the DB level and translated to a 409 in the service.
        // No image uploaded: the service seeds a default DiceBear avatar.
        // The avatar is optional, so a failed upload must not block the
        // workspace: fall back to that default and let the owner change it
        // later.
        let avatarUrl: string | undefined;
        if (image) {
            try {
                avatarUrl = await this.uploadAvatarImage(image, user.id);
            } catch (error: unknown) {
                this.logger.warn(
                    `Workspace avatar upload failed for user ${user.id}, using the default avatar: ${error instanceof Error ? error.message : String(error)}`
                );
            }
        }

        const newWorkspace = await this.workSpaceService.create(
            user,
            { ...body, image: avatarUrl },
            undefined,
            language
        );

        await this.activityService.createByUserWithWorkspace(
            user,
            newWorkspace,
            {
                action: ENUM_ACTIVITY_ACTION.CREATE,
                subject: ENUM_POLICY_SUBJECT.WORKSPACE,
                metadata: {
                    id: newWorkspace.id,
                    name: newWorkspace.name,
                },
            }
        );

        await this.onboardedEmail.send(user, newWorkspace);

        return { data: this.workSpaceService.mapGet(newWorkspace) };
    }

    @WorkSpaceOwnerUpdateDoc()
    @Response('workspace.update')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.WORKSPACE,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @Put('/:workspace/update')
    @UseInterceptors(
        FileInterceptor('image', {
            storage: multer.memoryStorage(),
            limits: {
                fileSize: 5 * 1024 * 1024,
                files: 1,
            },
        })
    )
    @ApiConsumes('multipart/form-data')
    async updateWorkSpace(
        @AuthJwtPayload('user') userId: string,
        @Body() body: WorkSpaceUpdateRequestDto,
        @WorkspacePayload() workspace: WorkspaceEntity,
        @UploadedFile(
            new FileTypePipe([
                ENUM_FILE_MIME_IMAGE.JPG,
                ENUM_FILE_MIME_IMAGE.JPEG,
                ENUM_FILE_MIME_IMAGE.PNG,
                ENUM_FILE_MIME_IMAGE.WEBP,
            ])
        )
        image?: Express.Multer.File
    ) {
        if (!workspace) {
            throw new NotFoundException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'workspace.error.notFound',
            });
        }
        if (workspace.owner.id !== userId) {
            throw new ConflictException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.USER_NOT_OWNER,
                message: 'workspace.error.userNotOwner',
            });
        }
        // Snapshot before update(): the service mutates this entity, so
        // reading it afterwards would record old == new in the audit row.
        const before = {
            name: workspace.name,
            slug: workspace.slug,
            avatar: workspace.avatar,
        };
        // Only pass an image when this request uploaded one: an undefined
        // image lets the service keep the current avatar, or switch to the
        // chosen preset.
        const avatarUrl = image
            ? await this.uploadAvatarImage(image, userId)
            : undefined;
        await this.workSpaceService.update(workspace, {
            ...body,
            image: avatarUrl,
        });
        const user = await this.userService.findOneById(userId);
        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.WORKSPACE,
            metadata: {
                _id: workspace.id,
                name: workspace.name,
                old: {
                    name: before.name,
                    slug: before.slug,
                    avatar: before.avatar,
                    // owner: workspace.owner,
                },
                new: {
                    name: body.name,
                    slug: body.slug,
                    avatar: workspace.avatar,
                    // owner: body.owner,
                },
            },
        });
    }

    @WorkSpaceOwnerDeleteDoc()
    @Response('workspace.delete')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.WORKSPACE,
        action: [ENUM_POLICY_ACTION.DELETE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @Delete('/:workspace/delete')
    async deleteWorkSpace(
        @AuthJwtPayload('user') userId: string,
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<boolean>> {
        if (workspace.owner.id !== userId) {
            throw new ConflictException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.USER_NOT_OWNER,
                message: 'workspace.error.userNotOwner',
            });
        }

        await this.workSpaceService.delete(workspace, userId);

        const user = await this.userService.findOneById(userId);
        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.DELETE,
            subject: ENUM_POLICY_SUBJECT.WORKSPACE,
            metadata: {
                id: workspace.id,
                name: workspace.name,
            },
        });

        return { data: true };
    }

    @WorkspaceInvitationDoc()
    @Response('workspace.owner.inviteMember.success')
    // Each invitation sends an email from our domain (#247 review).
    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.MEMBER,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @Post('/invite-member/:workspace')
    async inviteMemberToWorkSpace(
        @AuthJwtPayload('user') userId: string,
        @Body() body: WorkSpaceInviteMemberRequestDto,
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Req() request?: IRequestApp
    ) {
        // Generate invitation link and get details. The invitation targets
        // the workspace resolved from the URL by the guard (WorkspacePayload)
        // — never a different workspace this caller happens to own — and the
        // guard has already authorized the caller against it, so the service
        // does no separate owner-only lookup.
        const { invitationLink, expiresAt, invitationId } =
            await this.workSpaceService.generateInvitationLinkWithDetails(
                userId,
                body,
                this.homeUrl,
                workspace
            );

        this.logger.debug(
            `Generated link expiresAt ${expiresAt.toLocaleDateString('vi-VN')}: ${invitationLink}`
        );

        // The invitee has no language of their own yet, so the email follows
        // the inviter's (#185).
        const inviter = await this.userService.findOneById(userId);
        const inviterName = inviter?.name?.trim() || inviter?.email || '';

        // Before the email: a failed audit write then fails an invitation
        // nobody received yet, and a retry reuses the pending invitation.
        await this.activityService.createByUserWithWorkspace(
            inviter,
            workspace,
            {
                action: ENUM_ACTIVITY_ACTION.INVITE_MEMBER,
                subject: ENUM_POLICY_SUBJECT.INVITATION,
                // Ids only: the audit log is append-only and outlives the
                // invitee's email.
                metadata: { id: invitationId },
            }
        );

        await this.emailService.sendInvitationToWorkSpace(
            {
                email: body.invitedEmail,
                name: '',
            },
            {
                invitationLink,
                workspaceName: workspace.name,
                inviterName,
                expiresAt,
                language: request?.__language,
            }
        );

        const user = await this.userService.findOneByEmail(body.invitedEmail);

        // Already has an account: tell them in the app too. The link is the
        // same accept as the email's (and as Accept on /onboard).
        if (user) {
            await this.notificationService.createWorkspaceInvitation(
                user.id,
                userId,
                {
                    id: workspace.id,
                    name: workspace.name,
                    invitationLink,
                    invitationId,
                    inviterName,
                }
            );
        }

        return {
            data: {
                invitationLink,
                expiresAt,
            },
        };
    }

    @Response('workspace.details')
    @WorkSpaceOwnerGetDoc()
    @WorkspaceMemberOrOwnerProtected()
    @UserProtected()
    @AuthJwtAccessProtected()
    @Get('/:workspace')
    async details(
        @AuthJwtPayload('user') _userId: string,
        @WorkspacePayload() workspace: WorkspaceEntity
    ) {
        return { data: workspace };
    }
}
