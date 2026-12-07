import { WorkspaceMemberListResponseDto } from '@app/modules/workspace/dtos/response/workspace-member.list.response.dto';
import { instanceToPlain, plainToInstance } from 'class-transformer';

describe('WorkspaceMemberListResponseDto', () => {
    const seen = new Date('2026-12-06T10:40:00.000Z');
    const member = (lastSeenAt: Date | null) =>
        plainToInstance(WorkspaceMemberListResponseDto, {
            id: 'm1',
            user: { id: 'u1', name: 'Ngọc', email: 'n@x.vn', lastSeenAt },
            role: { id: 'r1', name: 'Sales' },
        });

    it("carries the member's last activity on the member, not on the user", () => {
        const plain = instanceToPlain(member(seen));

        expect(plain.lastActiveAt).toEqual(seen);
        expect(plain.user.lastSeenAt).toBeUndefined();
    });

    it('leaves it empty for a member who never signed in', () => {
        expect(instanceToPlain(member(null)).lastActiveAt).toBeNull();
    });
});
