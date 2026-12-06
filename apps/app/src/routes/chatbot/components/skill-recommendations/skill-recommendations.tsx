import { useAttachSkillToChatbot, useCloneSkill } from "@/hooks/api/skills";
import { Button, Checkbox, Label, Text, toast } from "@medusajs/ui";
import type { AgentProfile } from "@repo/agent-blueprint";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { ROUTES } from "@/routes/constants";
import { withOriginAgent } from "@/utils/origin-agent";
import { IconSearch } from "@tabler/icons-react";
import { RecommendedToolRow } from "./recommended-tool-row";
import {
  useSkillRecommendations,
  type ShopAnswers,
} from "./use-skill-recommendations";

type Props = {
  workspace: string;
  chatbotId: string;
  profile: AgentProfile;
  /** Called with how many skills were added; 0 when skipped. */
  onDone: (added: number) => void;
  /** Shows a skip button next to add. */
  skippable?: boolean;
  /** Lets the AI pick the tools from what the shop uses. */
  shop?: ShopAnswers;
};

const LIST =
  "bg-ui-bg-base shadow-borders-base divide-ui-border-base flex flex-col divide-y overflow-hidden rounded-lg";

/**
 * Skill templates suggested for an agent's jobs, ticked by default, and the
 * tools worth connecting. Adding copies each ticked template into the
 * workspace and turns it on for the agent.
 */
export const SkillRecommendations: FC<Props> = ({
  workspace,
  chatbotId,
  profile,
  onDone,
  skippable,
  shop,
}) => {
  const { t } = useTranslation();
  const { skills, tools } = useSkillRecommendations(
    workspace,
    chatbotId,
    profile,
    shop,
  );
  const { cloneSkill } = useCloneSkill(workspace);
  const { attachSkillToChatbot } = useAttachSkillToChatbot(
    workspace,
    chatbotId,
  );
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  const ticked = skills.filter((s) => !unticked.has(s.id));
  const toggle = (id: string) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // Each template is tried on its own, so one failure does not stop the
  // rest. With none added the step stays open to try again.
  const add = async () => {
    setAdding(true);
    let added = 0;
    for (const template of ticked) {
      try {
        const res = await cloneSkill(template.id);
        const skillId = (res?.data as A)?.data?.id as string | undefined;
        if (!skillId) continue;
        await attachSkillToChatbot({ skillId });
        added++;
      } catch {
        // Counted below as not added.
      }
    }
    setAdding(false);
    if (added < ticked.length) toast.error(t("skillRecommendations.addFailed"));
    if (added === 0) return;
    toast.success(t("skillRecommendations.added", { count: added }));
    onDone(added);
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {skills.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
            {t("skillRecommendations.skills")}
          </Text>
          <ul className={LIST}>
            {skills.map((skill) => (
              <li key={skill.id}>
                <Label className="flex cursor-pointer items-start gap-x-3 px-3 py-2.5">
                  <Checkbox
                    className="mt-0.5"
                    checked={!unticked.has(skill.id)}
                    onCheckedChange={() => toggle(skill.id)}
                  />
                  <span className="flex min-w-0 flex-col">
                    <Text size="small" weight="plus" leading="compact">
                      {skill.name}
                    </Text>
                    {skill.description && (
                      <Text
                        size="xsmall"
                        leading="compact"
                        className="text-ui-fg-subtle line-clamp-1"
                      >
                        {skill.description}
                      </Text>
                    )}
                  </span>
                </Label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(tools.length > 0 || shop) && (
        <div className="flex flex-col gap-1.5">
          <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
            {t("skillRecommendations.tools.title")}
          </Text>
          {tools.length > 0 && (
            <ul className={LIST}>
              {tools.map((tool) => (
                <RecommendedToolRow
                  key={tool.slug}
                  workspace={workspace}
                  chatbotId={chatbotId}
                  slug={tool.slug}
                  reason={tool.reason}
                />
              ))}
            </ul>
          )}
          <Button
            size="small"
            variant="transparent"
            className="self-start"
            asChild
          >
            <a
              href={withOriginAgent(
                `/${workspace}/${ROUTES.Tools}/marketplace`,
                chatbotId,
              )}
              target="_blank"
              rel="noreferrer"
            >
              <IconSearch size={15} />
              {t("skillRecommendations.findMore")}
            </a>
          </Button>
        </div>
      )}
      <div className="flex gap-2">
        {skills.length > 0 && (
          <Button
            size="small"
            onClick={add}
            isLoading={adding}
            disabled={ticked.length === 0}
          >
            {t("skillRecommendations.add", { count: ticked.length })}
          </Button>
        )}
        {skippable && (
          <Button
            size="small"
            variant="secondary"
            disabled={adding}
            onClick={() => onDone(0)}
          >
            {skills.length > 0 ? t("actions.skip") : t("actions.next")}
          </Button>
        )}
      </div>
    </div>
  );
};
