import { plainToInstance } from 'class-transformer';
import { WorkSpaceGetResponseDto } from '../../../../src/modules/workspace/dtos/response/workspace.get.response';
import { WorkSpaceListResponseDto } from '../../../../src/modules/workspace/dtos/response/workspace.list.response';

// Team size and source are for Ecbot's own analysis, not for members.
const workspace = {
    id: 'w1',
    name: 'Acme',
    businessType: 'restaurant',
    teamSize: 'SOLO',
    acquisitionSource: 'TIKTOK',
};

describe('workspace responses keep the marketing answers internal', () => {
    it.each([WorkSpaceGetResponseDto, WorkSpaceListResponseDto])(
        '%p drops team size and source, keeps the business type',
        Dto => {
            const out = JSON.parse(
                JSON.stringify(plainToInstance(Dto, workspace))
            );

            expect(out.teamSize).toBeUndefined();
            expect(out.acquisitionSource).toBeUndefined();
            expect(out.businessType).toBe('restaurant');
        }
    );
});
