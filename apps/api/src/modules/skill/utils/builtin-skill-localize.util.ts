import { isDeepStrictEqual } from 'node:util';
import { compileSkill, type SkillStep } from '@repo/agent-blueprint';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';
import { BUILTIN_SKILLS_VI } from 'src/modules/skill/constants/builtin-skills.vi.constant';
import type {
    BuiltinSkillTranslation,
    ILocalizedBuiltinSkill,
} from 'src/modules/skill/interfaces/builtin-skill.interface';

const TRANSLATIONS: Record<string, Record<string, BuiltinSkillTranslation>> = {
    vi: BUILTIN_SKILLS_VI,
};

interface ILocalizableSkill {
    slug: string;
    name: string;
    description?: string | null;
    guardrails?: string[] | null;
    steps?: SkillStep[] | null;
    workspace?: unknown;
    updatedBy?: unknown;
}

const translateSteps = (
    steps: SkillStep[],
    text: Record<string, string>
): SkillStep[] =>
    steps.map(step => {
        if (step.type === 'if') {
            return {
                ...step,
                branches: step.branches.map(b => ({
                    ...b,
                    condition: text[b.id] ?? b.condition,
                    steps: translateSteps(b.steps, text),
                })),
                ...(step.otherwise && {
                    otherwise: translateSteps(step.otherwise, text),
                }),
            };
        }
        return text[step.id] ? { ...step, text: text[step.id] } : step;
    });

// A builtin template in the reader's language. Only what is still as seeded
// is translated: an admin's edits have no translation to match. A template
// nobody edited but seeded from an older version keeps its body and gets the
// translated title.
export const localizeBuiltinSkill = (
    skill: ILocalizableSkill,
    language?: string
): ILocalizedBuiltinSkill | undefined => {
    if (skill.workspace || !language) return undefined;
    const tr = TRANSLATIONS[language.split('-')[0]]?.[skill.slug];
    const def = BUILTIN_SKILLS.find(t => t.slug === skill.slug);
    if (!tr || !def) return undefined;
    if (skill.name !== def.name || skill.description !== def.description) {
        return undefined;
    }
    const title = { name: tr.name, description: tr.description };
    const bodyAsSeeded = isDeepStrictEqual(
        { guardrails: skill.guardrails, steps: skill.steps },
        { guardrails: def.guardrails, steps: def.steps }
    );
    if (!bodyAsSeeded) return skill.updatedBy ? undefined : title;
    const steps = translateSteps(def.steps, tr.text);
    return {
        ...title,
        guardrails: tr.guardrails,
        steps,
        instructions: compileSkill({
            name: tr.name,
            guardrails: tr.guardrails,
            format: 'STEPS',
            steps,
            toolName: () => undefined,
        }),
    };
};
