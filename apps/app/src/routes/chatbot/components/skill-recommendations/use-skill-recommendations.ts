import { useSuggestTools } from "@/hooks/api/agent-builder";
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

/** What the builder learned about the shop, for the AI to pick its tools. */
export type ShopAnswers = {
  /** What the owner manages orders, stock or appointments with ("" = nothing). */
  uses: string;
  description?: string | null;
};

/**
 * The skill templates and marketplace tools suggested for an agent, from
 * its jobs. With `shop`, the AI picks the tools from what the shop uses;
 * without it they come from a fixed map by job. A template this workspace's catalog lacks is left out, and so is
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
  shop?: ShopAnswers,
) {
  const templates = useListSkills(workspace, TEMPLATES, {
    enabled: !!profile,
  });
  const attached = useChatbotSkills(workspace, chatbotId, {
    enabled: !!chatbotId && !!profile,
  });

  const installed = useListTools(workspace, TOOLS, { enabled: !!profile });
  const picked = useSuggestTools(
    workspace,
    {
      businessType: profile?.businessType ?? "",
      goals: profile?.goals ?? [],
      uses: shop?.uses ?? "",
      ...(shop?.description ? { description: shop.description } : {}),
    },
    { enabled: !!profile && !!shop },
  );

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
  const suggested = !profile
    ? []
    : shop
      ? picked.tools
      : recommendTools(profile).map((slug) => ({ slug, reason: "" }));
  const tools = suggested.filter((tool) => !connected.has(tool.slug));

  return {
    skills,
    tools,
    isLoading:
      templates.isLoading ||
      attached.isLoading ||
      installed.isLoading ||
      (!!shop && picked.isLoading),
    isError: templates.isError || attached.isError,
  };
}
