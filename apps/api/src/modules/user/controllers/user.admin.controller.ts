import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { randomUUID } from 'crypto';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { runBatch } from '@app/common/batch/utils/run-batch.util';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { EntityManager } from '@mikro-orm/postgresql';
import {
    BadRequestException,
    Body,
    ConflictException,
    Controller,
    ForbiddenException,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Logger,
    NotFoundException,
    Patch,
    Post,
    Put,
    Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MessageService } from 'src/common/message/services/message.service';
import {
    PaginationQuery,
    PaginationQueryFilterEqual,
    PaginationQueryFilterInEnum,
} from 'src/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import { IRequestApp } from 'src/common/request/interfaces/request.interface';
import { RequestRequiredPipe } from 'src/common/request/pipes/request.required.pipe';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import {
    IResponse,
    IResponsePaging,
} from 'src/common/response/interfaces/response.interface';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import {
    IAuthJwtAccessTokenPayload,
    IAuthJwtRefreshTokenPayload,
    IAuthPassword,
} from 'src/modules/auth/interfaces/auth.interface';
import { AuthImpersonateResponseDto } from 'src/modules/auth/dtos/response/auth.impersonate.response.dto';
import { AuthService } from 'src/modules/auth/services/auth.service';
import { ImpersonationService } from 'src/modules/auth/services/impersonation.service';
import { ENUM_COUNTRY_STATUS_CODE_ERROR } from 'src/modules/country/enums/country.status-code.enum';
import { CountryService } from 'src/modules/country/services/country.service';
import { ENUM_SEND_EMAIL_PROCESS } from 'src/modules/email/enums/email.enum';
import { ENUM_PASSWORD_HISTORY_TYPE } from 'src/modules/password-history/enums/password-history.enum';
import { PasswordHistoryService } from 'src/modules/password-history/services/password-history.service';
import {
    PolicyAbilityProtected,
    PolicyRoleProtected,
} from 'src/modules/policy/decorators/policy.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { ENUM_ROLE_STATUS_CODE_ERROR } from 'src/modules/role/enums/role.status-code.enum';
import { RoleService } from 'src/modules/role/services/role.service';
import { SessionService } from 'src/modules/session/services/session.service';
import {
    USER_DEFAULT_AVAILABLE_SEARCH,
    USER_DEFAULT_POLICY_ROLE_TYPE,
    USER_DEFAULT_STATUS,
    USER_ADMIN_AVAILABLE_ORDER_BY,
} from 'src/modules/user/constants/user.list.constant';
import {
    UserParam,
    UserProtected,
} from 'src/modules/user/decorators/user.decorator';
import {
    UserAdminBatchStatusDoc,
    UserAdminBatchVerifyEmailDoc,
    UserAdminCreateDoc,
    UserAdminGetDoc,
    UserAdminImpersonateDoc,
    UserAdminListDoc,
    UserAdminUpdateDoc,
    UserAdminUpdateStatusDoc,
    UserAdminVerifyEmailDoc,
} from 'src/modules/user/docs/user.admin.doc';
import { UserBatchStatusRequestDto } from 'src/modules/user/dtos/request/user.batch-status.request.dto';
import { UserCreateRequestDto } from 'src/modules/user/dtos/request/user.create.request.dto';
import { UserUpdateStatusRequestDto } from 'src/modules/user/dtos/request/user.update-status.request.dto';
import { UserUpdateRequestDto } from 'src/modules/user/dtos/request/user.update.request.dto';
import { UserCreateResponseDto } from 'src/modules/user/dtos/response/user.create.response.dto';
import { UserListResponseDto } from 'src/modules/user/dtos/response/user.list.response.dto';
import { UserProfileResponseDto } from 'src/modules/user/dtos/response/user.profile.response.dto';
import {
    ENUM_USER_SIGN_UP_FROM,
    ENUM_USER_STATUS,
} from 'src/modules/user/enums/user.enum';
import { ENUM_USER_STATUS_CODE_ERROR } from 'src/modules/user/enums/user.status-code.enum';
import { UserNotSelfPipe } from 'src/modules/user/pipes/user.not-self.pipe';
import {
    UserActiveParsePipe,
    UserParsePipe,
} from 'src/modules/user/pipes/user.parse.pipe';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import { UserService } from 'src/modules/user/services/user.service';
import { VerificationService } from 'src/modules/verification/services/verification.service';

@ApiTags('modules.admin.user')
@Controller({
    version: '1',
    path: '/user',
})
export class UserAdminController {
    private readonly logger = new Logger(UserAdminController.name, {
        timestamp: true,
    });

    constructor(
        private readonly em: EntityManager,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly paginationService: PaginationService,
        private readonly roleService: RoleService,
        private readonly authService: AuthService,
        private readonly impersonationService: ImpersonationService,
        private readonly sessionService: SessionService,
        private readonly userService: UserService,
        private readonly countryService: CountryService,
        private readonly passwordHistoryService: PasswordHistoryService,
        private readonly activityService: ActivityService,
        private readonly verificationService: VerificationService
    ) {}

    @UserAdminListDoc()
    @ResponsePaging('user.list')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @PaginationQuery({
            availableSearch: USER_DEFAULT_AVAILABLE_SEARCH,
            defaultOrderBy: 'lastSeenAt',
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
            availableOrderBy: USER_ADMIN_AVAILABLE_ORDER_BY,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @PaginationQueryFilterInEnum(
            'status',
            USER_DEFAULT_STATUS,
            ENUM_USER_STATUS
        )
        status: Record<string, any>,
        @PaginationQueryFilterInEnum(
            'role.type',
            USER_DEFAULT_POLICY_ROLE_TYPE,
            ENUM_POLICY_ROLE_TYPE,
            {
                queryField: 'roleType',
            }
        )
        roleType: Record<string, any>,
        @PaginationQueryFilterEqual('country._id', {
            queryField: 'country',
        })
        country: Record<string, any>
    ): Promise<IResponsePaging<UserListResponseDto>> {
        const find: Record<string, any> = {
            ..._search,
            ...status,
            ...roleType,
            ...country,
        };

        const users: UserEntity[] =
            await this.userService.findAllWithRoleAndCountry(find, {
                limit: _limit,
                offset: _offset,
                order: _order,
            });
        const total: number =
            await this.userService.getTotalWithRoleAndCountry(find);
        const totalPage: number = this.paginationService.totalPage(
            total,
            _limit
        );

        const mapped = this.userService.mapList(users);

        return {
            _pagination: { total, totalPage },
            data: mapped,
        };
    }

    @UserAdminGetDoc()
    @Response('user.get')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/get/:user')
    async get(
        @UserParam('user', RequestRequiredPipe, UserParsePipe) user: UserEntity
    ): Promise<IResponse<UserProfileResponseDto>> {
        const userWithRole: UserEntity = await this.userService.join(user);
        const mapped: UserProfileResponseDto =
            this.userService.mapProfile(userWithRole);

        return { data: mapped };
    }

    @UserAdminCreateDoc()
    @Response('user.create')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.CREATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/create')
    async create(
        @AuthJwtPayload('user') createBy: string,
        @Body()
        { email, role, name, country, gender }: UserCreateRequestDto,
        // The admin's language: the new user has no preference yet.
        @Headers('x-custom-lang') language?: string
    ): Promise<IResponse<UserCreateResponseDto>> {
        const promises: Promise<any>[] = [
            this.roleService.findOneById(role),
            this.userService.existByEmail(email),
            this.countryService.findOneById(country),
        ];

        const [checkRole, emailExist, checkCountry] =
            await Promise.all(promises);

        if (!checkRole) {
            throw new NotFoundException({
                statusCode: ENUM_ROLE_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'role.error.notFound',
            });
        } else if (!checkCountry) {
            throw new NotFoundException({
                statusCode: ENUM_COUNTRY_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'country.error.notFound',
            });
        } else if (emailExist) {
            throw new ConflictException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.EMAIL_EXIST,
                message: 'user.error.emailExist',
            });
        }

        const passwordString = this.authService.createPasswordRandom();
        const password: IAuthPassword = await this.authService.createPassword(
            passwordString,
            {
                temporary: true,
            }
        );

        const result = await this.em.transactional(async _em => {
            const created = await this.userService.create(
                {
                    email,
                    country,
                    role,
                    name,
                    gender,
                },
                password,
                ENUM_USER_SIGN_UP_FROM.ADMIN
            );

            const verification =
                await this.verificationService.createEmailByUser(created);

            await this.passwordHistoryService.createByAdmin(created, {
                by: createBy,
                type: ENUM_PASSWORD_HISTORY_TYPE.SIGN_UP,
            });

            await this.activityService.createByAdmin(created, createBy, {
                action: ENUM_ACTIVITY_ACTION.CREATE,
                subject: ENUM_POLICY_SUBJECT.USER,
                metadata: {
                    user: {
                        id: created.id,
                    },
                },
            });

            try {
                await Promise.all([
                    this.cloudTasksClient.enqueue(
                        'email',
                        ENUM_SEND_EMAIL_PROCESS.CREATE,
                        {
                            send: { email: created.email, name: created.name },
                            data: {
                                passwordExpiredAt: password.passwordExpired,
                                password: passwordString,
                                language,
                            },
                        },
                        {
                            taskName: `${ENUM_SEND_EMAIL_PROCESS.CREATE}-${created.id}`,
                        }
                    ),
                    this.cloudTasksClient.enqueue(
                        'email',
                        ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
                        {
                            send: { email, name },
                            data: {
                                otp: verification.otp,
                                expiredAt: verification.expiredDate,
                                reference: verification.reference,
                                language,
                            },
                        },
                        {
                            taskName: `${ENUM_SEND_EMAIL_PROCESS.VERIFICATION}-${created.id}`,
                        }
                    ),
                ]);
            } catch (err) {
                this.logger.warn(
                    `Email queue failed after admin user create [userId=${created.id}, jobs=${ENUM_SEND_EMAIL_PROCESS.CREATE},${ENUM_SEND_EMAIL_PROCESS.VERIFICATION}] (non-fatal):`,
                    (err as Error)?.message
                );
            }

            return {
                data: { id: created.id, password: passwordString },
            };
        });

        return result;
    }

    @UserAdminUpdateDoc()
    @Response('user.update')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/update/:user')
    async update(
        @UserParam('user', RequestRequiredPipe, UserParsePipe, UserNotSelfPipe)
        user: UserEntity,
        @AuthJwtPayload<IAuthJwtRefreshTokenPayload>()
        { user: userFromPayload }: IAuthJwtRefreshTokenPayload,
        @Body() { name, country, role, gender }: UserUpdateRequestDto
    ): Promise<void> {
        const checkRole = await this.roleService.findOneActiveById(role);
        if (!checkRole) {
            throw new NotFoundException({
                statusCode: ENUM_ROLE_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'role.error.notFound',
            });
        }

        const checkCountry = await this.countryService.findOneById(country);
        if (!checkCountry) {
            throw new NotFoundException({
                statusCode: ENUM_COUNTRY_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'country.error.notFound',
            });
        }

        await this.em.transactional(async em => {
            await this.userService.update(user, {
                name,
                country,
                role,
                gender,
            });

            await this.activityService.createByAdmin(user, userFromPayload, {
                action: ENUM_ACTIVITY_ACTION.UPDATE,
                subject: ENUM_POLICY_SUBJECT.USER,
                metadata: {
                    old: {
                        name: user.name,
                        country: user.country,
                        role: user.role,
                        gender: user.gender,
                    },
                    new: {
                        name,
                        country,
                        role,
                        gender,
                    },
                },
            });
        });
    }

    @UserAdminVerifyEmailDoc()
    @Response('user.verifyEmail')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/update/:user/verify-email')
    async verifyEmail(
        @UserParam('user', RequestRequiredPipe, UserParsePipe, UserNotSelfPipe)
        user: UserEntity,
        @AuthJwtPayload<IAuthJwtRefreshTokenPayload>()
        { user: userFromPayload }: IAuthJwtRefreshTokenPayload
    ): Promise<void> {
        await this.verifyEmailOf(user, userFromPayload);
    }

    @UserAdminBatchVerifyEmailDoc()
    @Response('user.batchVerifyEmail')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/verify-email')
    async batchVerifyEmail(
        @Body() { ids }: BatchIdsRequestDto,
        @AuthJwtPayload<IAuthJwtAccessTokenPayload>()
        admin: IAuthJwtAccessTokenPayload
    ): Promise<IResponse<BatchResultResponseDto>> {
        const data = await runBatch(ids, async id => {
            const user = await this.findBatchTarget(id, admin);
            await this.verifyEmailOf(user, admin.user);
        });

        return { data };
    }

    private async verifyEmailOf(
        user: UserEntity,
        userFromPayload: string
    ): Promise<void> {
        if (user.verification?.email) return;

        await this.em.transactional(async em => {
            await this.userService.updateVerificationEmail(user, { em });
            // Retire the pending code: a correct code still opens a session.
            await this.verificationService.inactiveEmailManyByUser(user.id, {
                em,
            });

            await this.activityService.createByAdmin(user, userFromPayload, {
                action: ENUM_ACTIVITY_ACTION.UPDATE,
                subject: ENUM_POLICY_SUBJECT.USER,
                metadata: {
                    old: { emailVerified: false },
                    new: { emailVerified: true },
                },
            });
        });
    }

    @UserAdminUpdateStatusDoc()
    @Response('user.updateStatus')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/update/:user/status')
    async updateStatus(
        @UserParam('user', RequestRequiredPipe, UserParsePipe, UserNotSelfPipe)
        user: UserEntity,
        @Body() { status }: UserUpdateStatusRequestDto,
        @AuthJwtPayload<IAuthJwtRefreshTokenPayload>()
        { user: userFromPayload }: IAuthJwtRefreshTokenPayload,
        @Headers('x-custom-lang') language?: string
    ): Promise<IResponse<void>> {
        await this.applyStatus(user, status, userFromPayload, language);

        return {
            _metadata: {
                customProperty: {
                    messageProperties: {
                        status: status.toLowerCase(),
                    },
                },
            },
        };
    }

    @UserAdminBatchStatusDoc()
    @Response('user.batchStatus')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/status')
    async batchStatus(
        @Body() { ids, status }: UserBatchStatusRequestDto,
        @AuthJwtPayload<IAuthJwtAccessTokenPayload>()
        admin: IAuthJwtAccessTokenPayload,
        @Headers('x-custom-lang') language?: string
    ): Promise<IResponse<BatchResultResponseDto>> {
        const data = await runBatch(ids, async id => {
            const user = await this.findBatchTarget(id, admin);
            await this.applyStatus(user, status, admin.user, language);
        });

        return { data };
    }

    // The batch twin of UserParsePipe + UserNotSelfPipe: an admin can't act
    // on their own account, a super admin can.
    private async findBatchTarget(
        id: string,
        admin: IAuthJwtAccessTokenPayload
    ): Promise<UserEntity> {
        if (
            id === admin.user &&
            admin.type !== ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN
        ) {
            throw new BadRequestException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.NOT_SELF,
                message: 'user.error.notSelf',
            });
        }

        const user = await this.userService.findOneById(id);
        if (!user) {
            throw new NotFoundException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'user.error.notFound',
            });
        }

        return user;
    }

    // A BLOCKED user is frozen: any change, blocking again included, is
    // refused. Blocking emails the user the "account banned" notice.
    private async applyStatus(
        user: UserEntity,
        status: ENUM_USER_STATUS,
        userFromPayload: string,
        language?: string
    ): Promise<void> {
        if (user.status === ENUM_USER_STATUS.BLOCKED) {
            throw new BadRequestException({
                statusCode: ENUM_USER_STATUS_CODE_ERROR.STATUS_INVALID,
                message: 'user.error.statusInvalid',
                _metadata: {
                    customProperty: {
                        messageProperties: {
                            status: status.toLowerCase(),
                        },
                    },
                },
            });
        }

        // updateStatus changes the entity in place, so keep the old value.
        const previous = user.status;

        await this.em.transactional(async () => {
            await this.userService.updateStatus(user, { status });

            await this.activityService.createByAdmin(user, userFromPayload, {
                action: ENUM_ACTIVITY_ACTION.UPDATE,
                subject: ENUM_POLICY_SUBJECT.USER,
                metadata: {
                    old: {
                        status: previous,
                    },
                    new: {
                        status,
                    },
                },
            });

            if (status === ENUM_USER_STATUS.BLOCKED) {
                try {
                    await this.cloudTasksClient.enqueue(
                        'email',
                        ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED,
                        {
                            send: { email: user.email, name: user.name },
                            data: { language },
                        },
                        {
                            taskName: `${ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED}-${user.id}-${randomUUID()}`,
                        }
                    );
                } catch (err) {
                    this.logger.warn(
                        `Email queue failed after banning user [userId=${user.id}, job=${ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED}] (non-fatal):`,
                        (err as Error)?.message
                    );
                }
            }
        });
    }

    @UserAdminImpersonateDoc()
    @Response('user.impersonate')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/impersonate/:user')
    async impersonate(
        @UserParam(
            'user',
            RequestRequiredPipe,
            UserActiveParsePipe,
            UserNotSelfPipe
        )
        target: UserEntity,
        @AuthJwtPayload('user') adminId: string,
        @Req() request: IRequestApp
    ): Promise<IResponse<AuthImpersonateResponseDto>> {
        if (target.role.type !== ENUM_POLICY_ROLE_TYPE.USER) {
            throw new ForbiddenException({
                statusCode:
                    ENUM_USER_STATUS_CODE_ERROR.IMPERSONATE_TARGET_INVALID,
                message: 'user.error.impersonateTargetInvalid',
            });
        }
        if (target.status !== ENUM_USER_STATUS.ACTIVE) {
            throw new ForbiddenException({
                statusCode:
                    ENUM_USER_STATUS_CODE_ERROR.IMPERSONATE_TARGET_INVALID,
                message: 'user.error.impersonateTargetInvalid',
            });
        }

        const { session, issued } = await this.em.transactional(async em => {
            const session = await this.sessionService.createImpersonation(
                request,
                { user: target.id, impersonatedBy: adminId },
                { em }
            );
            // Only the holder of the newest nonce may renew the session.
            const nonce = this.impersonationService.newNonce();
            const issued = this.authService.createImpersonationToken(
                target,
                session.id,
                adminId,
                nonce
            );
            await this.sessionService.setLoginSession(
                target,
                session,
                issued.expiresIn * 1000
            );
            await this.impersonationService.storeNonce(
                session.id,
                nonce,
                issued.expiresIn * 1000
            );
            await this.activityService.createByAdmin(
                target,
                adminId,
                {
                    action: ENUM_ACTIVITY_ACTION.IMPERSONATE_START,
                    subject: ENUM_POLICY_SUBJECT.USER,
                    metadata: {
                        session: session.id,
                        sessionExpiresAt: session.expiredAt,
                    },
                },
                { em }
            );
            return { session, issued };
        });

        const code = await this.impersonationService.issue({
            ...issued,
            expiresAt: Date.now() + issued.expiresIn * 1000,
            sessionEndsAt: this.impersonationService.sessionEndsAt(
                session.createdAt
            ),
            impersonatedBy: adminId,
            session: session.id,
            target: {
                id: target.id,
                name: target.name,
                email: target.email,
            },
        });

        return { data: { code, expiresIn: issued.expiresIn } };
    }
}
