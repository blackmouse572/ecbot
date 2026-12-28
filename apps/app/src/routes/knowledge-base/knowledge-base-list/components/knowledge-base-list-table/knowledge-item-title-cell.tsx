import type { KbLinkProvider } from "@/routes/knowledge-base/constants";
import { LinkSourceLogo } from "@/routes/knowledge-base/components/link-source-logo";
import { KnowledgeItemTypeIcon } from "./knowledge-item-type-icon";

export function KnowledgeItemTitleCell({
  title,
  type,
  mime,
  provider,
  reason,
  warning,
}: {
  title: string;
  type: string;
  /** Mime of the uploaded file, for FILE and MEDIA items. */
  mime?: string;
  /** A shared file's app (Google Sheets, ...): its logo replaces the icon. */
  provider?: KbLinkProvider;
  /** Why the agent couldn't learn the item, in words, on a second line. */
  reason?: string;
  /** Why a shared file's last update failed; the agent keeps its copy. */
  warning?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {provider ? (
        <LinkSourceLogo provider={provider} size="2xsmall" />
      ) : (
        <KnowledgeItemTypeIcon type={type} mime={mime} />
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate">{title}</span>
        {reason ? (
          <span className="text-ui-fg-error txt-compact-xsmall truncate">
            {reason}
          </span>
        ) : (
          warning && (
            <span className="text-ui-tag-orange-text txt-compact-xsmall truncate">
              {warning}
            </span>
          )
        )}
      </div>
    </div>
  );
}
