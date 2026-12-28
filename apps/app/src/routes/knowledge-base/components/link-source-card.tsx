import { Badge, StatusBadge, Text } from "@medusajs/ui";
import { TextSwap } from "@/components/ai-chat/text-swap";
import { EASE_OUT } from "@/libs/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { KB_LINK_PROVIDERS, type KbLinkProvider } from "../constants";
import type { LinkPart } from "../utils/link-source";
import { LinkSourceLogo } from "./link-source-logo";
import { linkSourceMeta } from "./link-source-meta";

type Props = {
  provider: KbLinkProvider;
  title?: string | null;
  parts?: LinkPart[];
  rows?: number;
  words?: number;
  /** Still reading the file: a spinner on the logo and Đang đọc. */
  reading?: boolean;
};

/**
 * A pasted shared file under the link field (Doop G1, G2): its app logo, its
 * name, what it holds and each tab with its rows, laid out like a toolkit
 * card.
 */
export const LinkSourceCard: FC<Props> = ({
  provider,
  title,
  parts = [],
  rows,
  words,
  reading,
}) => {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();

  return (
    <div
      data-testid="link-source-card"
      className="bg-ui-bg-field flex flex-col gap-y-3 rounded-lg border p-4"
    >
      <div className="flex items-center gap-x-3">
        <LinkSourceLogo
          provider={provider}
          badge={reading ? "reading" : undefined}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Reading turns into the file's name and size in place. */}
          <Text size="small" weight="plus" className="flex">
            <TextSwap
              text={(reading ? t("knowledge_item.link.reading") : title) ?? ""}
            />
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle flex">
            <TextSwap
              text={
                reading
                  ? KB_LINK_PROVIDERS[provider].name
                  : `${linkSourceMeta({ provider, parts, rows, words }, t, i18n.language)} · ${t("knowledge_item.link.weekly")}`
              }
            />
          </Text>
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={reading ? "reading" : "readable"}
            className="shrink-0"
            initial={{ opacity: 0, scale: reduce ? 1 : 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.9 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
          >
            <StatusBadge color={reading ? "blue" : "green"}>
              {reading
                ? t("knowledge_item.link.statusReading")
                : t("knowledge_item.link.statusReadable")}
            </StatusBadge>
          </motion.span>
        </AnimatePresence>
      </div>
      {!reading && parts.length > 0 && (
        // The tabs arrive one after another, 30ms apart.
        <div className="flex flex-wrap gap-1">
          {parts.map((part, index) => (
            <motion.span
              key={part.name}
              initial={{ opacity: 0, y: reduce ? 0 : 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.2,
                ease: EASE_OUT,
                delay: Math.min(index, 8) * 0.03,
              }}
            >
              <Badge size="2xsmall" color="grey">
                {part.name} · {part.rows.toLocaleString(i18n.language)}
              </Badge>
            </motion.span>
          ))}
        </div>
      )}
    </div>
  );
};
