import type { FC } from "react";
import { ChangelogEntryRow } from "./changelog-entry-row";
import { useChangelog } from "./use-changelog";

interface ChangelogListProps {
  onNavigate: () => void;
}

export const ChangelogList: FC<ChangelogListProps> = ({ onNavigate }) => {
  const { entries, unread } = useChangelog();

  return (
    <ul>
      {entries.map((entry) => (
        <ChangelogEntryRow
          key={entry.id}
          entry={entry}
          unread={unread.has(entry.id)}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  );
};
