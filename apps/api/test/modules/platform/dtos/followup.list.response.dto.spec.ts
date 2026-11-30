import { plainToInstance } from 'class-transformer';
import {
    FollowupChatbotResponseDto,
    FollowupListResponseDto,
} from '../../../../src/modules/platform/dtos/response/followup.list.response.dto';

// @repo/client is generated from these docs. A `string | null` property
// documented without a type comes out as `{ [key: string]: unknown }` there.
describe('FollowupListResponseDto docs', () => {
    it.each([
        [FollowupListResponseDto, 'senderName'],
        [FollowupListResponseDto, 'triggerMessageId'],
        [FollowupChatbotResponseDto, 'avatar'],
    ] as const)('%p.%s is documented as a nullable string', (dto, property) => {
        expect(
            Reflect.getMetadata(
                'swagger/apiModelProperties', // @nestjs/swagger DECORATORS.API_MODEL_PROPERTIES
                dto.prototype,
                property
            )
        ).toMatchObject({ type: String, nullable: true });
    });
});

// The inbox shows what the bot will say when the follow-up fires.
describe('FollowupListResponseDto prompt', () => {
    it('exposes the instruction the bot wrote for itself', () => {
        const dto = plainToInstance(
            FollowupListResponseDto,
            {
                id: 'f-1',
                reason: 'set_menu_reminder',
                prompt: 'Ask whether they picked a set menu',
                status: 'SCHEDULED',
                scheduledAt: new Date(),
            },
            { excludeExtraneousValues: true }
        );

        expect(dto.prompt).toBe('Ask whether they picked a set menu');
    });
});
