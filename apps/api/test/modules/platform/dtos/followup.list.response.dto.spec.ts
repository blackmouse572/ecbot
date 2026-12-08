import { plainToInstance } from 'class-transformer';
import { ENUM_ACCOUNT_TYPE } from '../../../../src/modules/account/enums/account.enum';
import { ENUM_FOLLOWUP_STATUS } from '../../../../src/modules/platform/constants/followup.constant';
import {
    FollowupChatbotResponseDto,
    FollowupListResponseDto,
} from '../../../../src/modules/platform/dtos/response/followup.list.response.dto';

// @repo/client is generated from these docs. A `string | null` property
// documented without a type comes out as `{ [key: string]: unknown }` there.
describe('FollowupListResponseDto docs', () => {
    it.each([
        [FollowupListResponseDto, 'senderName'],
        [FollowupListResponseDto, 'senderAvatar'],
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

describe('FollowupListResponseDto customer', () => {
    const map = (conversation: object) =>
        plainToInstance(
            FollowupListResponseDto,
            {
                id: 'f1',
                chatbot: { id: 'c1', name: 'Bot' },
                conversation,
                reason: 'r',
                prompt: 'p',
                status: ENUM_FOLLOWUP_STATUS.SCHEDULED,
                scheduledAt: new Date(),
            },
            { excludeExtraneousValues: true }
        );

    it("names the customer's channel and photo, for the row on Nhắc hẹn", () => {
        const dto = map({
            id: 'conv1',
            senderName: 'Hà',
            senderAvatar: 'https://x/a.jpg',
            account: { type: ENUM_ACCOUNT_TYPE.ZALO_PAGE },
        });

        expect(dto.channel).toBe(ENUM_ACCOUNT_TYPE.ZALO_PAGE);
        expect(dto.senderAvatar).toBe('https://x/a.jpg');
    });

    it('leaves them empty when the conversation has neither', () => {
        const dto = map({ id: 'conv1' });

        expect(dto.channel).toBeNull();
        expect(dto.senderAvatar).toBeNull();
    });

    // A nameless customer is named the way the inbox names them (#673).
    it('carries the sender id for customers with no name', () => {
        const dto = map({ id: 'conv1', senderId: 'qa-followup-1129-001' });

        expect(dto.senderId).toBe('qa-followup-1129-001');
    });
});
