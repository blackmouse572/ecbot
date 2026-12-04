import { useChatbotSkills, useListSkills } from "@/hooks/api/skills";
import { useListTools } from "@/hooks/api/tools";
import {
  recommendSkills,
  recommendTools,
  type AgentProfile,
} from "@repo/agent-blueprint";

const TEMPLATES = { source: "template", perPage: 100 } as const;
const TOOLS = { perPage: 100 };

// The marketplace toolkit a workspace tool was installed from: Composio
// tools keep it as `toolkit`, Ecbot ones as `service`.
const toolkitOf = (source: unknown) => {
  const s = (source ?? {}) as { toolkit?: unknown; service?: unknown };
  const slug = s.toolkit ?? s.service;
  return typeof slug === "string" ? slug : undefined;
};

/**
 * The skill templates and marketplace tools suggested for an agent, from
 * its jobs. A template this workspace's catalog lacks is left out, and so is
 * one the agent already has, and a tool the workspace already installed.
 *
 * A copy keeps no link to its template, so "already has" compares names in
 * the reader's language: a copy made in another language, or renamed, is not
 * recognised and is suggested again.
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

  const installed = useListTools(workspace, TOOLS, { enabled: !!profile });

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

  const connected = new Set(
    (installed.tools ?? []).map((tool) => toolkitOf(tool.source)),
  );
  const tools = profile
    ? recommendTools(profile).filter((slug) => !connected.has(slug))
    : [];

  return {
    skills,
    tools,
    isLoading: templates.isLoading || attached.isLoading || installed.isLoading,
    isError: templates.isError || attached.isError,
  };
}
