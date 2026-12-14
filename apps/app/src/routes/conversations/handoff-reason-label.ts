import { HANDOFF_REASON_CODES } from "./constants";
import type { Translate } from "./sender-label";

/** A handoff reason in words: known codes get their label, anything else
 *  (a reason the bot wrote itself) is shown as written. */
export const handoffReasonLabel = (
  reason: string | null | undefined,
  t: Translate,
) =>
  reason && (HANDOFF_REASON_CODES as readonly string[]).includes(reason)
    ? t(`conversations.list.row.handoffReasons.${reason}`)
    : (reason ?? undefined);
