import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { WorkSpaceCreateRequestDto } from '../../../../src/modules/workspace/dtos/request/workspace.create.request';

async function errorFields(body: object): Promise<string[]> {
    const errors = await validate(
        plainToInstance(WorkSpaceCreateRequestDto, body)
    );
    return errors.map(e => e.property);
}

describe('WorkSpaceCreateRequestDto sign-up answers', () => {
    it('creates a workspace without them, since the owner may skip screen 2', async () => {
        await expect(errorFields({ name: 'Acme' })).resolves.toEqual([]);
    });

    it('accepts the answers the sign-up offers', async () => {
        await expect(
            errorFields({
                name: 'Acme',
                teamSize: 'SIX_TO_TWENTY',
                acquisitionSource: 'TIKTOK',
                businessType: 'restaurant',
            })
        ).resolves.toEqual([]);
    });

    it('rejects an answer the sign-up does not offer', async () => {
        await expect(
            errorFields({
                name: 'Acme',
                teamSize: 'FIFTY',
                acquisitionSource: 'RADIO',
                businessType: 'casino',
            })
        ).resolves.toEqual(['teamSize', 'acquisitionSource', 'businessType']);
    });
});
