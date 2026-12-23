import { Button, Text } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = {
  logo: ReactNode;
  name: string;
  problem: string;
  action: { label: string; to: string };
  /** The first broken connection gets the one strong button. */
  primary?: boolean;
};

/** A broken channel or tool: what it is, what stopped, and its own fix. */
export const ConnectionRow: FC<Props> = ({
  logo,
  name,
  problem,
  action,
  primary,
}) => (
  <li className="bg-ui-bg-base shadow-elevation-card-rest flex items-center gap-x-3 rounded-lg px-3 py-2">
    <span className="flex size-6 shrink-0 items-center justify-center">
      {logo}
    </span>
    <div className="min-w-0 flex-1">
      <Text size="small" weight="plus" leading="compact" className="truncate">
        {name}
      </Text>
      <Text
        size="xsmall"
        leading="compact"
        className="text-ui-fg-error truncate"
      >
        {problem}
      </Text>
    </div>
    <Button size="small" variant={primary ? "primary" : "secondary"} asChild>
      <Link to={action.to}>{action.label}</Link>
    </Button>
  </li>
);
