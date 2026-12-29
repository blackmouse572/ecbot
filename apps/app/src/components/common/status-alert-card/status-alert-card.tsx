import { Container, Heading, Text } from "@medusajs/ui";
import type { ReactNode } from "react";
import { Dither, type DitherTone } from "@repo/ui/common-components";

type StatusAlertCardProps = {
  icon?: ReactNode;
  title: string;
  description?: string;
  /** Call to action: right of the text, or under it on a phone. */
  action?: ReactNode;
  /** A state that needs the owner's eye gets a dither in its colour. */
  tone?: DitherTone;
};

/**
 * An icon, a heading and a muted line, used for account and usage status.
 * The action sits in its own column (a row under the text on a phone). The
 * dither covers the card from its bottom-right corner, centred in the empty
 * space by the action, where its dots are thinnest under the text.
 */
export const StatusAlertCard = ({
  icon,
  title,
  description,
  action,
  tone,
}: StatusAlertCardProps) => (
  <Container className="relative isolate grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
    {tone && (
      <>
        <Dither
          tone={tone}
          cy="100%"
          rx={112}
          ry={100}
          className="max-sm:hidden"
        />
        <Dither tone={tone} cy="100%" rx={160} ry={44} className="sm:hidden" />
      </>
    )}
    <span className="py-1">{icon}</span>
    <div className="min-w-0">
      <Heading level="h3">{title}</Heading>
      {description && (
        <Text size="xsmall" className="text-ui-fg-muted">
          {description}
        </Text>
      )}
    </div>
    {action && (
      <div className="col-start-2 py-1 sm:col-start-3 sm:row-start-1">
        {action}
      </div>
    )}
  </Container>
);
