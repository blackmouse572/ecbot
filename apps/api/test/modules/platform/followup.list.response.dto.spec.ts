import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { FollowupListResponseDto } from '@app/modules/platform/dtos/response/followup.list.response.dto';
import { ENUM_FOLLOWUP_STATUS } from '@app/modules/platform/constants/followup.constant';
import { plainToInstance } from 'class-transformer';

describe('FollowupListResponseDto', () => {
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
});
