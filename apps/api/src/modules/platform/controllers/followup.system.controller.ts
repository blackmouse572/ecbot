import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiKeySystemProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { FollowupPendingResponseDto } from '../dtos/response/followup.pending.response.dto';
import { FollowupScheduleRequestDto } from '../dtos/request/followup.schedule.request.dto';
import { FollowupService } from '../services/followup.service';

/**
 * Back-channel for the agent's proactive-followup tools. apps/ai POSTs here to
 * schedule a Cloud Task (after a delay or at a local wall-clock time), GETs to list a conversation's pending
 * followups, and DELETEs to cancel one. Scheduling/cancel logic lives here so
 * the Python side stays a thin tool runner.
 */
@ApiTags('modules.system.followup')
@Controller({ version: '1', path: '/followups' })
export class FollowupSystemController {
    constructor(private readonly followupService: FollowupService) {}

    @Post()
    @ApiKeySystemProtected()
    async schedule(
        @Body() dto: FollowupScheduleRequestDto
    ): Promise<{ followupId: string }> {
        if (dto.at != null && dto.delayMinutes != null) {
            throw new BadRequestException('followup.schedule.error.atAndDelay');
        }
        const followupId = await this.followupService.schedule(
            {
                conversationId: dto.conversationId,
                chatbotId: dto.chatbotId,
                userId: dto.userId,
                providerId: dto.providerId,
                // Anonymous channel senders have neither; null (not '') so the
                // task callback DTO keeps them optional.
                customerId: dto.customerId ?? null,
                contactPointId: dto.contactPointId ?? null,
                prompt: dto.prompt,
                reason: dto.reason,
                triggerMessageId: dto.triggerMessageId,
            },
            dto.at != null ? { at: dto.at } : { delayMinutes: dto.delayMinutes }
        );
        return { followupId };
    }

    @Get()
    @ApiKeySystemProtected()
    async list(
        @Query('conversationId') conversationId: string
    ): Promise<FollowupPendingResponseDto[]> {
        const followups =
            await this.followupService.findScheduledByConversation(
                conversationId
            );

        return this.followupService.mapPending(followups);
    }

    @Delete(':id')
    @ApiKeySystemProtected()
    async cancel(
        @Param('id') id: string,
        @Query('conversationId') conversationId?: string
    ): Promise<{ cancelled: boolean }> {
        if (!conversationId) {
            throw new BadRequestException(
                'followup.cancel.error.missingConversationId'
            );
        }
        return {
            cancelled: await this.followupService.cancel(id, conversationId),
        };
    }
}
