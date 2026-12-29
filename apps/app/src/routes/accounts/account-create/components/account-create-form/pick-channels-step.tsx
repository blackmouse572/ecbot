import type { AccountLinkPreviewResponseDto } from "@/hooks/api";
import { EASE_OUT } from "@/libs/motion";
import NumberFlow from "@number-flow/react";
import { Button, Heading, Text } from "@medusajs/ui";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { PickChannelRow } from "./pick-channel-row";

type Props = {
  preview: AccountLinkPreviewResponseDto;
  /** What the login's channels are called: Facebook Pages or WhatsApp numbers. */
  noun: "page" | "number";
  isPending: boolean;
  onConfirm: (externalIds: string[]) => void;
  /** Back to the sign-in, to start over with a fresh one. */
  onBack: () => void;
};

/**
 * Connect dialog step after the sign-in: the login's channels, none ticked.
 * Only the ticked ones connect. A channel another workspace has can't be
 * ticked, and once the plan's free channels are all ticked the rest lock.
 */
export const PickChannelsStep: FC<Props> = ({
  preview,
  noun,
  isPending,
  onConfirm,
  onBack,
}) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [picked, setPicked] = useState<string[]>([]);
  const { candidates, slotsLeft } = preview;
  const available = candidates.filter((c) => c.state === "AVAILABLE");
  // Channels already here reconnect with the rest, so a reconnect needs no
  // new pick.
  const linkedHere = candidates.filter((c) => c.state === "LINKED_HERE");
  const connecting = picked.length + linkedHere.length;
  const full = slotsLeft !== null && picked.length >= slotsLeft;
  const nounLabel = t(`accounts.create.pick.noun.${noun}`);

  const toggle = (externalId: string, checked: boolean) =>
    setPicked((prev) =>
      checked ? [...prev, externalId] : prev.filter((id) => id !== externalId),
    );

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <div className="flex items-start justify-between gap-x-4">
        <div>
          <Heading>
            {t("accounts.create.pick.title", { noun: nounLabel })}
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.create.pick.description", { noun: nounLabel })}
          </Text>
        </div>
        <div className="flex shrink-0 items-center gap-x-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={onBack}
          >
            {t("actions.back")}
          </Button>
          <Button
            type="button"
            disabled={connecting === 0}
            isLoading={isPending}
            onClick={() => onConfirm(picked)}
          >
            {t("accounts.create.pick.connect", {
              count: connecting,
              noun: nounLabel,
            })}
          </Button>
        </div>
      </div>

      {candidates.length === 0 ? (
        <Text size="small" className="text-ui-fg-subtle">
          {t("accounts.create.pick.empty")}
        </Text>
      ) : (
        <div className="overflow-hidden rounded-lg shadow-borders-base">
          <div className="flex items-center justify-between border-b border-ui-border-base bg-ui-bg-subtle px-4 py-2.5">
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t("accounts.create.pick.available", {
                count: available.length,
                noun: nounLabel,
              })}
            </Text>
            <Text
              size="xsmall"
              weight="plus"
              className="flex items-center gap-x-1 tabular-nums"
            >
              {t("accounts.create.pick.selected")}
              <span>
                <NumberFlow value={picked.length} />
                {slotsLeft !== null && `/${slotsLeft}`}
              </span>
            </Text>
          </div>
          <ul className="divide-y divide-ui-border-base">
            {candidates.map((candidate, index) => (
              <motion.li
                key={candidate.externalId}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  ease: EASE_OUT,
                  delay: reduce ? 0 : Math.min(index, 8) * 0.03,
                }}
              >
                <PickChannelRow
                  candidate={candidate}
                  checked={picked.includes(candidate.externalId)}
                  disabled={full}
                  onCheckedChange={(checked) =>
                    toggle(candidate.externalId, checked)
                  }
                />
              </motion.li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
