import type { SkillStep } from '@repo/agent-blueprint';

// A builtin template in another language. `text` maps each step or branch id
// to its text or condition; ids and step types stay those of the template.
export interface BuiltinSkillTranslation {
    name: string;
    description: string;
    guardrails: string[];
    text: Record<string, string>;
}

// A builtin template in the reader's language. Only the title is set when the
// stored body is older than the current definition.
export interface ILocalizedBuiltinSkill {
    name: string;
    description: string;
    guardrails?: string[];
    steps?: SkillStep[];
    instructions?: string;
}
