import { useWorkspace } from "@/hooks/api/workspace";
import {
  AcademicCap,
  FolderOpen,
  Puzzle,
  Sparkles,
  SquaresPlus,
} from "@medusajs/icons";
import type { INavItem } from "@repo/ui/layout";
import { useTranslation } from "react-i18next";

import { LazyFeatureHint } from "@/components/guide";
import { ROUTES } from "@/routes";
import { enterpriseNavItems } from "@/routes/enterprise.nav";
import { BlockedAccountsBadge } from "./blocked-accounts-badge";

/** The sidebar's Thiết lập group: what the owner sets up once and checks
 * now and then. */
export const useSetupRoutes = (): Omit<INavItem, "pathname">[] => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const baseUrl = `/${workspace?.slug}`;

  return [
    {
      label: t("agents.title"),
      to: `${baseUrl}/${ROUTES.Chatbot}`,
      icon: <Sparkles />,
      ability: {
        action: "manage",
        subject: "CHATBOT",
      },
      hint: <LazyFeatureHint feature="chatbot" icon={<Sparkles />} />,
      foldItems: true,
      items: [
        {
          label: t("knowledgeBase.title"),
          to: `${baseUrl}/${ROUTES.KnowledgeBase}`,
          icon: <FolderOpen />,
          ability: {
            action: "manage",
            subject: "KNOWLEDGE_BASE",
          },
          hint: <LazyFeatureHint feature="knowledge" icon={<FolderOpen />} />,
        },
        {
          label: t("tools.title"),
          to: `${baseUrl}/${ROUTES.Tools}`,
          icon: <Puzzle />,
          ability: {
            action: "manage",
            subject: "TOOL",
          },
          hint: <LazyFeatureHint feature="tools" icon={<Puzzle />} />,
        },
        {
          label: t("skills.title"),
          to: `${baseUrl}/${ROUTES.Skills}`,
          icon: <AcademicCap />,
          ability: {
            action: "read",
            subject: "SKILL",
          },
          hint: <LazyFeatureHint feature="skills" icon={<AcademicCap />} />,
        },
      ],
    },
    {
      label: t("channels.title"),
      to: `${baseUrl}/${ROUTES.Accounts}`,
      icon: <SquaresPlus />,
      ability: {
        action: "manage",
        subject: "ACCOUNT",
      },
      hint: <LazyFeatureHint feature="accounts" icon={<SquaresPlus />} />,
      // Red: the one count in the sidebar that is a failure, not a to-do.
      badge: <BlockedAccountsBadge />,
    },
    // Top level: the Agents section folds away outside its own pages.
    ...enterpriseNavItems({ t, baseUrl }),
  ];
};
