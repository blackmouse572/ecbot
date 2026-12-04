import { MaintenanceBuiltinSkillScript } from 'src/modules/maintenance/scripts/builtin-skill.script';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';

describe('MaintenanceBuiltinSkillScript', () => {
    let skillRepository: {
        findOne: jest.Mock;
        create: jest.Mock;
        save: jest.Mock;
    };
    let s3: { putItem: jest.Mock };

    const build = () =>
        new MaintenanceBuiltinSkillScript(skillRepository as any, s3 as any);

    beforeEach(() => {
        skillRepository = {
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn(async data => data),
            save: jest.fn(async data => data),
        };
        s3 = {
            putItem: jest.fn(async ({ key }) => ({ bucket: 'priv', key })),
        };
    });

    it('creates every missing built-in skill and counts it', async () => {
        const counts = await build().run();

        expect(counts).toEqual({
            created: BUILTIN_SKILLS.length,
            updated: 0,
            skipped: 0,
        });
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

    it('skips a template that is already current, so it is safe to run again', async () => {
        const def = BUILTIN_SKILLS[0];
        skillRepository.findOne.mockResolvedValueOnce({
            ...def,
            format: 'STEPS',
            updatedBy: null,
        });

        const counts = await build().run();

        expect(counts).toEqual({
            created: BUILTIN_SKILLS.length - 1,
            updated: 0,
            skipped: 1,
        });
        expect(skillRepository.save).not.toHaveBeenCalled();
    });

    it('refreshes an older template nobody edited to the current steps', async () => {
        const def = BUILTIN_SKILLS[0];
        const old = {
            slug: def.slug,
            name: def.name,
            description: def.description,
            format: 'CONTENT',
            guardrails: [],
            steps: null,
            updatedBy: null,
            s3: { key: 'old' },
        };
        skillRepository.findOne.mockResolvedValueOnce(old);

        const counts = await build().run();

        expect(counts.updated).toBe(1);
        expect(skillRepository.save).toHaveBeenCalledWith(
            expect.objectContaining({
                format: 'STEPS',
                steps: def.steps,
                guardrails: def.guardrails,
                s3: expect.objectContaining({
                    key: `skills/builtin/${def.slug}.md`,
                }),
            })
        );
    });

    it('leaves a template an admin edited as it is', async () => {
        skillRepository.findOne.mockResolvedValueOnce({
            slug: BUILTIN_SKILLS[0].slug,
            name: 'Our refund rules',
            format: 'CONTENT',
            updatedBy: { id: 'admin' },
        });

        const counts = await build().run();

        expect(counts.skipped).toBe(1);
        expect(skillRepository.save).not.toHaveBeenCalled();
    });

    it('leaves a template an admin deleted as it is', async () => {
        skillRepository.findOne.mockResolvedValueOnce({
            slug: BUILTIN_SKILLS[0].slug,
            name: BUILTIN_SKILLS[0].name,
            format: 'CONTENT',
            updatedBy: null,
            deleted: true,
        });

        const counts = await build().run();

        expect(counts.skipped).toBe(1);
        expect(skillRepository.save).not.toHaveBeenCalled();
    });
});
