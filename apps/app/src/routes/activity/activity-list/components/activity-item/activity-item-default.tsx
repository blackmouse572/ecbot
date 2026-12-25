import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { useGetSkill } from "@/hooks/api/skills";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import type { ActivityListResponseDto } from "@repo/client";
import { LinkButton, Section, SectionRow } from "@repo/ui/common-components";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@repo/ui/components";
import { type ParseKeys } from "i18next";
import type React from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ActivityItem } from "./activity-item";
import {
  ACTIVITY_MESSAGE_MAP,
  ACTIVITY_SUBJECT_MESSAGE_MAP,
  PLATFORM_ID_PATTERN,
} from "./constant";

export interface Props {
  item: ActivityListResponseDto;
  /** The list already shows the day above, so show the time only. */
  timeOnly?: boolean;
}
export function ActivityItemDefault(props: Props) {
  const metadata = (props.item.metadata as A) || {};
  // Older skill on and off rows stored ids only.
  return props.item.subject === "SKILL" &&
    metadata.skillId &&
    !metadata.name ? (
    <UnnamedSkillItem {...props} />
  ) : (
    <ActivityRow {...props} />
  );
}

/** Fills in the skill's name. A deleted skill stays unnamed. */
function UnnamedSkillItem({ item, timeOnly }: Props) {
  const { workspaceSlug } = useWorkspaceParams();
  const metadata = (item.metadata as A) || {};
  const { skill } = useGetSkill(workspaceSlug!, metadata.skillId, {
    retry: false,
  });
  const named = skill
    ? { ...item, metadata: { ...metadata, id: skill.id, name: skill.name } }
    : item;
  return <ActivityRow item={named as typeof item} timeOnly={timeOnly} />;
}

function ActivityRow({ item, timeOnly }: Props) {
  const { workspaceSlug } = useWorkspaceParams();
  const { t } = useTranslation();

  // Unlike other subjects, KNOWLEDGE_BASE metadata doesn't use a uniform
  // `{ id, name }` shape (it varies per endpoint: KB itself vs. an item
  // inside it) - resolve the display name across every shape in use.
  const getDisplayName = (): string | undefined => {
    const metadata = (item.metadata as A) || {};
    if (item.subject === "CONVERSATION") {
      const name: string | undefined = metadata.name;
      return name && !PLATFORM_ID_PATTERN.test(name)
        ? name
        : t("activities.conversation.unknownCustomer");
    }
    const name: string | undefined =
      metadata.name ??
      metadata.itemTitle ??
      metadata.knowledgeBaseName ??
      undefined;
    // Old customer rows stored the tag (or assignment) id as the name.
    if (item.subject === "CUSTOMER" && name && PLATFORM_ID_PATTERN.test(name)) {
      return t("activities.customer.unknown");
    }
    return name;
  };

  // Returns undefined when this subject/action has no detail page (or
  // enough metadata) to link to - callers must render plain text instead.
  const getLink = (): string | undefined => {
    const metadata = (item.metadata as A) || {};
    switch (item.subject) {
      case "CHATBOT":
        return `/${workspaceSlug}/chatbot/${metadata.id}`;
      case "ACCOUNT":
        return `/${workspaceSlug}/account/${metadata.id}`;
      case "WORKSPACE":
        return `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.Workspace}`;
      case "CONVERSATION":
        return `/${workspaceSlug}/${ROUTES.Conversations}/${metadata.id}`;
      case "SKILL":
        return `/${workspaceSlug}/${ROUTES.Skills}/${metadata.id}`;
      case "ROLE":
        return `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceRoles}/${metadata.id}`;
      case "KNOWLEDGE_BASE":
        // Only item-level activities carry both ids (KB-level activities and
        // the chatbot<->item link/unlink events don't - no detail page for
        // those yet, so they fall through to plain text below).
        return metadata.knowledgeBaseId && metadata.itemId
          ? `/${workspaceSlug}/${ROUTES.KnowledgeBase}/${metadata.knowledgeBaseId}/item/${metadata.itemId}`
          : undefined;
      case "CUSTOMER":
        // Tag rows carry the customer id; merge rows carry a suggestion id,
        // and old rows none at all.
        return (metadata.kind === "tag_apply" ||
          metadata.kind === "tag_remove") &&
          metadata.id
          ? `/${workspaceSlug}/${ROUTES.Customers}/${metadata.id}`
          : undefined;
      case "TOOL":
        if (!metadata.id) return undefined;
        if (item.action === "tool_start_install") {
          return `/${workspaceSlug}/${ROUTES.Tools}/marketplace/${metadata.id}`;
        }
        // Only rows whose id is a tool id carry `kind`; older enable/disable
        // and update-actions rows stored a chat-tool row id instead.
        return metadata.kind === "tool"
          ? `/${workspaceSlug}/${ROUTES.Tools}/${metadata.id}`
          : undefined;
      default:
        return undefined;
    }
  };

  const getComponents = (): Record<string, React.ReactElement> => {
    const metadata = (item.metadata as A) || {};
    const name = getDisplayName();
    const link = getLink();
    // `<link/>` only makes sense when this subject has a detail page - fall
    // back to plain text so an i18n string referencing it never 404s.
    const linkComponent = link ? (
      <LinkButton asChild>
        <Link to={link}>{name}</Link>
      </LinkButton>
    ) : (
      <>{name}</>
    );

    switch (item.action) {
      case "link_account_chatbot":
      case "unlink_account_chatbot":
        return {
          account: (
            <LinkButton asChild>
              <Link to={`/${workspaceSlug}/account/${metadata.accountId}`}>
                {metadata.accountName}
              </Link>
            </LinkButton>
          ),
          link: linkComponent,
        };
      default:
        return { link: linkComponent };
    }
  };

  const getMessage = (): ParseKeys => {
    const metadata = (item.metadata as A) || {};
    if (metadata.kind === "tag_apply") return "activities.customerTag.apply";
    if (metadata.kind === "tag_remove") return "activities.customerTag.remove";
    if (metadata.kind === "tag_delete") return "activities.customerTag.delete";

    if (
      item.subject === "SKILL" &&
      (item.action === "chatbot_skill_enable" ||
        item.action === "chatbot_skill_disable")
    ) {
      const state =
        item.action === "chatbot_skill_enable" ? "enable" : "disable";
      if (!metadata.name) return `activities.skill.${state}Unnamed`;
      if (metadata.chatbotName) return `activities.skill.${state}For`;
    }

    const bySubject =
      ACTIVITY_SUBJECT_MESSAGE_MAP[`${item.subject}:${item.action}`];
    const byAction = ACTIVITY_MESSAGE_MAP[item.action];
    return bySubject ?? byAction ?? "activities.unknown";
  };

  return (
    <ActivityItem>
      <ActivityItem.ByAvatar
        variant="squared"
        // 09b: 32px on a computer, 28px on a phone.
        className="max-sm:size-7"
        src={(item.by as A)?.photo?.url}
        fallback={getAvatarFallback(
          item.by?.name ?? t("activities.bot"),
        ).toUpperCase()}
      />
      <ActivityItem.Body>
        <ActivityItem.Title>
          {item.by ? (
            <HoverCard>
              <HoverCardTrigger asChild>
                <Link
                  to={`/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceMember}/${item.by.id}`}
                >
                  <ActivityItem.Name user={item.by} />
                </Link>
              </HoverCardTrigger>
              <HoverCardContent>
                <Section variant="spaced">
                  <SectionRow title={t("fields.name")} value={item.by.name} />
                  <SectionRow title={t("fields.email")} value={item.by.email} />
                </Section>
              </HoverCardContent>
            </HoverCard>
          ) : (
            // No member did it: the bot raised a handoff.
            <span className="txt-compact-small-plus text-ui-fg-base">
              {t("activities.bot")}
            </span>
          )}
          &nbsp;
          <Trans
            i18nKey={getMessage() as A}
            values={{
              name: getDisplayName(),
              tag: (item.metadata as A)?.tagName,
              agent: (item.metadata as A)?.chatbotName,
            }}
            components={getComponents()}
          />
        </ActivityItem.Title>
        <ActivityItem.Time
          date={new Date(item.createdAt)}
          timeOnly={timeOnly}
        />
      </ActivityItem.Body>
    </ActivityItem>
  );
}
