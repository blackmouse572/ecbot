import { MaintenanceBuiltinSkillScript } from 'src/modules/maintenance/scripts/builtin-skill.script';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';

describe('MaintenanceBuiltinSkillScript', () => {
    let skillRepository: { findOne: jest.Mock; create: jest.Mock };
    let s3: { putItem: jest.Mock };

    const build = () =>
        new MaintenanceBuiltinSkillScript(skillRepository as any, s3 as any);

    beforeEach(() => {
        skillRepository = {
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn(async data => data),
        };
        s3 = {
            putItem: jest.fn(async ({ key }) => ({ bucket: 'priv', key })),
        };
    });

    it('creates every missing built-in skill and counts it', async () => {
        const counts = await build().run();

        expect(counts).toEqual({ created: BUILTIN_SKILLS.length, skipped: 0 });
        expect(skillRepository.create).toHaveBeenCalledTimes(
            BUILTIN_SKILLS.length
        );
        expect(skillRepository.create).toHaveBeenCalledWith(
            expect.objectContaining({
                workspace: null,
                slug: BUILTIN_SKILLS[0].slug,
            })
        );
    });

    it('skips a skill that already exists, so it is safe to run again', async () => {
        skillRepository.findOne.mockResolvedValueOnce({ id: 'existing' });

        const counts = await build().run();

        expect(counts).toEqual({
            created: BUILTIN_SKILLS.length - 1,
            skipped: 1,
        });
    });
});
