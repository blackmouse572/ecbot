import { ENUM_SEND_EMAIL_PROCESS } from '@app/modules/email/enums/email.enum';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { WorkSpaceRepository } from '@app/modules/workspace/repository/repositories/workspace.repository';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { Injectable, Logger } from '@nestjs/common';
import { CLS_REQ, ClsService } from 'nestjs-cls';
import { IRequestApp } from 'src/common/request/interfaces/request.interface';

/**
 * Welcomes a new owner by email once sign-up ends, that is when their first
 * workspace exists. Later workspaces (even after deleting the first) and
 * invited members get nothing. Never
 * fails the workspace create.
 */
@Injectable()
export class OnboardedEmailService {
    private readonly logger = new Logger(OnboardedEmailService.name);

    constructor(
        private readonly workspaceRepository: WorkSpaceRepository,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly cls: ClsService
    ) {}

    async send(owner: UserEntity, workspace: WorkspaceEntity): Promise<void> {
        try {
            // Soft-deleted workspaces count too: deleting the first and
            // making another is not a new sign-up.
            const owned = await this.workspaceRepository.getTotal({
                owner: owner.id,
            });
            if (owned !== 1) return;

            await this.cloudTasksClient.enqueue(
                'email',
                ENUM_SEND_EMAIL_PROCESS.ONBOARDED,
                {
                    send: { email: owner.email, name: owner.name },
                    data: {
                        workspaceName: workspace.name,
                        dashboardUrl: `/${workspace.slug}/dashboard`,
                        language:
                            this.cls.get<IRequestApp>(CLS_REQ)?.__language,
                    },
                },
                // A fixed name also stops a double submit: Cloud Tasks
                // refuses a reused name for about an hour.
                { taskName: `${ENUM_SEND_EMAIL_PROCESS.ONBOARDED}-${owner.id}` }
            );
        } catch (err: unknown) {
            this.logger.warn(
                `Welcome email for user ${owner.id} failed (non-fatal): ${(err as Error)?.message}`
            );
        }
    }
}
