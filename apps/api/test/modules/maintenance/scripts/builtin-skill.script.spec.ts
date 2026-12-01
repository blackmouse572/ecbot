import { MaintenanceBuiltinSkillScript } from 'src/modules/maintenance/scripts/builtin-skill.script';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';

describe('MaintenanceBuiltinSkillScript', () => {
    let forked: Record<string, jest.Mock>;
    let s3: { putItem: jest.Mock };

    const build = () =>
        new MaintenanceBuiltinSkillScript(
            { fork: () => forked } as any,
            s3 as any
        );

    beforeEach(() => {
        forked = {
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn((_entity, data) => data),
            persist: jest.fn(),
            flush: jest.fn().mockResolvedValue(undefined),
        };
        s3 = {
            putItem: jest.fn(async ({ key }) => ({ bucket: 'priv', key })),
        };
    });

    it('creates every missing built-in skill and counts it', async () => {
        const counts = await build().run();

        expect(counts).toEqual({ created: BUILTIN_SKILLS.length, skipped: 0 });
        expect(forked.persist).toHaveBeenCalledTimes(BUILTIN_SKILLS.length);
        expect(forked.flush).toHaveBeenCalled();
    });

    it('skips a skill that already exists, so it is safe to run again', async () => {
        forked.findOne.mockResolvedValueOnce({ id: 'existing' });

        const counts = await build().run();

        expect(counts).toEqual({
            created: BUILTIN_SKILLS.length - 1,
            skipped: 1,
        });
    });
});
