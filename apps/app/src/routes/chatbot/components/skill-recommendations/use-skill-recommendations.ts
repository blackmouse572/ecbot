import { useChatbotSkills, useListSkills } from "@/hooks/api/skills";
import {
  recommendSkills,
  recommendTools,
  type AgentProfile,
} from "@repo/agent-blueprint";

const TEMPLATES = { source: "template", perPage: 100 } as const;

/**
 * The skill templates and marketplace tools suggested for an agent, from
 * its jobs. A template this workspace's catalog lacks is left out, and so is
 * one the agent already has (by its localized name, which a copy keeps).
 */
export function useSkillRecommendations(
  workspace: string,
  chatbotId: string,
  profile: AgentProfile | null,
) {
  const templates = useListSkills(workspace, TEMPLATES, {
    enabled: !!profile,
  });
  const attached = useChatbotSkills(workspace, chatbotId, {
    enabled: !!chatbotId && !!profile,
  });

  const have = new Set(
    attached.chatbotSkills.map((s) => s.name.trim().toLowerCase()),
  );
  const bySlug = new Map((templates.skills ?? []).map((s) => [s.slug, s]));
  const skills = profile
    ? recommendSkills(profile)
        .map((slug) => bySlug.get(slug))
        .filter((s) => !!s && !have.has(s.name.trim().toLowerCase()))
        .map((s) => s!)
    : [];

  return {
    skills,
    tools: profile ? recommendTools(profile) : [],
    isLoading: templates.isLoading || attached.isLoading,
    isError: templates.isError || attached.isError,
  };
}
