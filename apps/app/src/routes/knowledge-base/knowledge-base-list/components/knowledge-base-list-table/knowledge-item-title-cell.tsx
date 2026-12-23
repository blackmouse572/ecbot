import { KnowledgeItemTypeIcon } from "./knowledge-item-type-icon";

export function KnowledgeItemTitleCell({
  title,
  type,
  mime,
  reason,
}: {
  title: string;
  type: string;
  /** Mime of the uploaded file, for FILE and MEDIA items. */
  mime?: string;
  /** Why the agent couldn't learn the item, in words, on a second line. */
  reason?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <KnowledgeItemTypeIcon type={type} mime={mime} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate">{title}</span>
        {reason && (
          <span className="text-ui-fg-error txt-compact-xsmall truncate">
            {reason}
          </span>
        )}
      </div>
    </div>
  );
}
