import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { WorkSpaceUpdateRequestDto } from '../../../../src/modules/workspace/dtos/request/workspace.update.request';

// Sign-up answers are set once, at create; the global whitelist must reject
// them on update.
function errorsFor(payload: Record<string, unknown>): string[] {
    return validateSync(plainToInstance(WorkSpaceUpdateRequestDto, payload), {
        whitelist: true,
        forbidNonWhitelisted: true,
    }).map(e => e.property);
}

describe('WorkSpaceUpdateRequestDto sign-up answers', () => {
    it('still accepts a new name', () => {
        expect(errorsFor({ name: 'Acme' })).toEqual([]);
    });

    it('rejects the sign-up answers', () => {
        expect(
            errorsFor({
                name: 'Acme',
                teamSize: 'SOLO',
                acquisitionSource: 'TIKTOK',
                businessType: 'restaurant',
            })
        ).toEqual(['teamSize', 'acquisitionSource', 'businessType']);
    });
});
