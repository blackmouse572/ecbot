import { Alert, Text } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import type { KbLinkProvider } from "../constants";
import { LinkSourceLogo } from "./link-source-logo";

type Props = {
  provider: KbLinkProvider;
  variant: "error" | "warning";
  title: string;
  description: ReactNode;
  /** The fix, on the right: Kiểm tra lại, Thử lại. */
  action?: ReactNode;
  /** Match the card this alert replaces, so the logo keeps its size. */
  logoSize?: "small" | "large";
};

/**
 * A shared file that can't be read (Doop G2, G4). Medusa's Alert, but its
 * leading icon gives way to the file's logo with the state as a badge.
 */
export const LinkSourceAlert: FC<Props> = ({
  provider,
  variant,
  title,
  description,
  action,
  logoSize = "small",
}) => (
  <Alert
    variant={variant}
    data-testid={`link-source-alert-${variant}`}
    className="grid-cols-1 [&>svg]:hidden"
  >
    <div className="flex items-center gap-x-3">
      <LinkSourceLogo provider={provider} size={logoSize} badge={variant} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Text size="small" weight="plus">
          {title}
        </Text>
        <Text size="small" className="text-ui-fg-subtle">
          {description}
        </Text>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  </Alert>
);
