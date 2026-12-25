import { ChatbotSkillEntity } from 'src/modules/skill/repository/entities/chatbot-skill.entity';

/**
 * What the log keeps when a skill is turned on or off for an agent. `id` and
 * `name` are the skill's, as on every other skill row.
 */
export const skillLinkActivityMetadata = (
    row: ChatbotSkillEntity,
    chatbotId: string,
    skillId: string
) => ({
    id: skillId,
    name: row.skill.name,
    skillId,
    chatbotId,
    chatbotName: row.chatbot.name,
});
