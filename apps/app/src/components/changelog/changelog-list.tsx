import type { FC } from "react";
import { useParams } from "react-router-dom";
import { useResolvedWorkspaceSlug } from "@/hooks/api/workspace";
import { ChangelogEntryRow } from "./changelog-entry-row";
import { useChangelog } from "./use-changelog";

interface ChangelogListProps {
  onNavigate: () => void;
}

export const ChangelogList: FC<ChangelogListProps> = ({ onNavigate }) => {
  const { entries, unread } = useChangelog();
  // The Help menu is on account settings pages too, which have no slug in
  // the URL: links there open the workspace the user was last in.
  const { workspaceSlug } = useParams<{ workspaceSlug?: string }>();
  const resolved = useResolvedWorkspaceSlug();

  return (
    <ul>
      {entries.map((entry) => (
        <ChangelogEntryRow
          key={entry.id}
          entry={entry}
          unread={unread.has(entry.id)}
          workspaceSlug={workspaceSlug ?? resolved.slug}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  );
};
