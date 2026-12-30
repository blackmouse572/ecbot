import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import type { AccountListResponseDto } from "@repo/client";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { EASE_OUT } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { PlusMini } from "@medusajs/icons";
import {
  Badge,
  Button,
  Checkbox,
  Heading,
  Input,
  Label,
  Text,
  Tooltip,
  clx,
} from "@medusajs/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { LEARN_PICKER_PAGE_SIZE } from "../constants";
import { ScrollArea } from "@repo/ui/components";
import { motion, useReducedMotion } from "motion/react";
import { useId, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type Props = {
  /** The channels a learn run can read (Facebook Pages and Instagram for now). */
  accounts: AccountListResponseDto[];
  /** The channel the builder was opened from, when a run can read it: ticked and tagged. */
  currentId?: string;
  /** The builder's own draft agent (a restart), which never counts as another agent. */
  ownChatbotId?: string | null;
  starting: boolean;
  /** The agent name is the one answer needed before the draft is made. */
  onStart: (accountIds: string[], agentName: string) => void;
  onDescribe: () => void;
};

/** L1: the builder's first step, which channels the agent learns the shop from. */
export const LearnPicker: FC<Props> = ({
  accounts,
  currentId,
  ownChatbotId,
  starting,
  onStart,
  onDescribe,
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { workspaceSlug } = useWorkspaceParams();
  const [picked, setPicked] = useState<string[]>(() =>
    currentId && accounts.some((a) => a.id === currentId)
      ? [currentId]
      : accounts.length === 1
        ? [accounts[0].id]
        : [],
  );
  const [agentName, setAgentName] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const nameId = useId();
  const search = query.trim().toLocaleLowerCase();
  const matching = search
    ? accounts.filter((a) => a.name.toLocaleLowerCase().includes(search))
    : accounts;
  const pages = Math.max(
    1,
    Math.ceil(matching.length / LEARN_PICKER_PAGE_SIZE),
  );
  const shown = Math.min(page, pages - 1);
  const from = shown * LEARN_PICKER_PAGE_SIZE;
  const visible = matching.slice(from, from + LEARN_PICKER_PAGE_SIZE);
  const paged = accounts.length > LEARN_PICKER_PAGE_SIZE;
  const toggle = (id: string) =>
    setPicked((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    );

  return (
    <ScrollArea
      className="h-full min-h-0 flex-1"
      viewportClassName="[&>div]:!h-full"
    >
      <div className="flex min-h-full flex-col items-center justify-center p-4 md:p-8">
        <div className="flex w-full max-w-[600px] flex-col gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <Heading level="h1" className="animate-text-rise">
              {t("agentBuilder.learn.pickTitle")}
            </Heading>
            <Text className="text-ui-fg-subtle animate-text-rise-late">
              {t("agentBuilder.learn.pickSubtitle")}
            </Text>
          </div>

          <div className="animate-reveal flex flex-col gap-1.5">
            <Label htmlFor={nameId} weight="plus">
              {t("agentBuilder.learn.nameLabel")}
            </Label>
            <Input
              id={nameId}
              value={agentName}
              maxLength={120}
              placeholder={t("agentBuilder.questions.agentName.placeholder")}
              onChange={(e) => setAgentName(e.target.value)}
              disabled={starting}
              aria-required
            />
            <Text size="small" className="text-ui-fg-subtle">
              {t("agentBuilder.learn.nameHint")}
            </Text>
          </div>

          <div className="bg-ui-bg-base shadow-elevation-card-rest overflow-hidden rounded-lg">
            <div className="bg-ui-bg-subtle border-ui-border-base flex items-center justify-between border-b px-4 py-2.5">
              <Text size="small" className="text-ui-fg-subtle">
                {t("agentBuilder.learn.connected", { count: accounts.length })}
              </Text>
              <Text size="small" weight="plus">
                {t("agentBuilder.learn.picked", { count: picked.length })}
              </Text>
            </div>
            {paged && (
              <div className="border-ui-border-base border-b p-3">
                <Input
                  type="search"
                  size="small"
                  value={query}
                  placeholder={t("agentBuilder.learn.search")}
                  aria-label={t("agentBuilder.learn.search")}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                />
              </div>
            )}
            <ul className="divide-ui-border-base divide-y">
              {!visible.length && (
                <li className="text-ui-fg-subtle px-4 py-3">
                  <Text size="small">{t("agentBuilder.learn.noMatch")}</Text>
                </li>
              )}
              {visible.map((account, i) => {
                const checked = picked.includes(account.id);
                const channel = channelOf(account.type);
                const otherAgent =
                  account.chatbot && account.chatbot.id !== ownChatbotId
                    ? account.chatbot.name
                    : null;
                return (
                  <motion.li
                    key={`${shown}:${account.id}`}
                    initial={
                      reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.18,
                      ease: EASE_OUT,
                      delay: Math.min(i, 5) * 0.03,
                    }}
                  >
                    <label
                      className={clx(
                        "flex cursor-pointer items-center gap-3 px-4 py-3",
                        "transition-colors duration-150 ease-out",
                        checked
                          ? "bg-ui-bg-highlight"
                          : "hover:bg-ui-bg-base-hover",
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggle(account.id)}
                        disabled={starting}
                      />
                      <span className="bg-ui-bg-base shadow-borders-base flex size-9 shrink-0 items-center justify-center rounded-md">
                        <PlatformIcon type={account.type} size={20} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex min-w-0 items-baseline gap-2">
                          <Text weight="plus" className="truncate">
                            {account.name}
                          </Text>
                          <Text
                            size="small"
                            className="text-ui-fg-subtle shrink-0"
                          >
                            {channel.label}
                          </Text>
                        </span>
                        <Text size="small" className="text-ui-fg-subtle">
                          {t(
                            account.type === "FACEBOOK_PAGE"
                              ? "agentBuilder.learn.readPage"
                              : "agentBuilder.learn.readProfile",
                          )}
                        </Text>
                      </span>
                      {otherAgent && (
                        <Tooltip
                          content={t("agentBuilder.learn.inUse", {
                            agent: otherAgent,
                          })}
                          maxWidth={260}
                        >
                          <span
                            role="img"
                            aria-label={t("agentBuilder.learn.inUse", {
                              agent: otherAgent,
                            })}
                            className="text-ui-tag-orange-icon flex shrink-0"
                          >
                            <IconAlertTriangle size={16} stroke={1.75} />
                          </span>
                        </Tooltip>
                      )}
                      {account.id === currentId && (
                        <Badge size="2xsmall" color="blue">
                          {t("agentBuilder.learn.current")}
                        </Badge>
                      )}
                    </label>
                  </motion.li>
                );
              })}
              <li>
                <Link
                  to={`/${workspaceSlug}/${ROUTES.Accounts}/create`}
                  className="hover:bg-ui-bg-base-hover flex items-center gap-3 px-4 py-3 pl-11 transition-colors duration-150 ease-out"
                >
                  <span className="border-ui-border-strong text-ui-fg-subtle flex size-9 shrink-0 items-center justify-center rounded-md border border-dashed">
                    <PlusMini />
                  </span>
                  <Text weight="plus">
                    {t("agentBuilder.learn.connectNew")}
                  </Text>
                </Link>
              </li>
            </ul>
            {paged && matching.length > 0 && (
              <div className="bg-ui-bg-subtle border-ui-border-base flex items-center justify-between gap-3 border-t px-4 py-2">
                <Text size="small" className="text-ui-fg-subtle tabular-nums">
                  {t("agentBuilder.learn.range", {
                    from: from + 1,
                    to: from + visible.length,
                    total: matching.length,
                  })}
                </Text>
                <div className="flex items-center gap-2">
                  <Text size="small" className="text-ui-fg-subtle tabular-nums">
                    {t("agentBuilder.learn.page", {
                      page: shown + 1,
                      pages,
                    })}
                  </Text>
                  <Button
                    size="small"
                    variant="transparent"
                    disabled={shown === 0}
                    onClick={() => setPage(shown - 1)}
                  >
                    {t("agentBuilder.learn.prevPage")}
                  </Button>
                  <Button
                    size="small"
                    variant="transparent"
                    disabled={shown >= pages - 1}
                    onClick={() => setPage(shown + 1)}
                  >
                    {t("agentBuilder.learn.nextPage")}
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text size="small" className="text-ui-fg-subtle">
              {t("agentBuilder.learn.noChannel")}{" "}
              <button
                type="button"
                className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover"
                onClick={onDescribe}
              >
                {t("agentBuilder.learn.describeInstead")}
              </button>
            </Text>
            <Button
              isLoading={starting}
              disabled={!picked.length || !agentName.trim()}
              onClick={() => onStart(picked, agentName.trim())}
            >
              {t("agentBuilder.learn.next")}
            </Button>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
};
