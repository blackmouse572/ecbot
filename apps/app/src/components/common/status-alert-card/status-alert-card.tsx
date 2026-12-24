import { Container, Heading, Text, clx } from "@medusajs/ui";
import type { ReactNode } from "react";
import { Dither, type DitherTone } from "../dither/dither";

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
 * The action sits in its own column (a row under the text on a phone), and
 * the dither fills that column's empty space, so it never runs under text.
 */
export const StatusAlertCard = ({
  icon,
  title,
  description,
  action,
  tone,
}: StatusAlertCardProps) => (
  <Container className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 overflow-hidden sm:grid-cols-[auto_minmax(0,1fr)_auto]">
    <span className="py-1">{icon}</span>
    <div className="min-w-0">
      <Heading level="h3">{title}</Heading>
      {description && (
        <Text size="xsmall" className="text-ui-fg-muted">
          {description}
        </Text>
      )}
    </div>
    {(action || tone) && (
      <div
        className={clx(
          "relative col-start-2 self-stretch py-1 sm:col-start-3 sm:row-start-1",
          !action && "h-8 sm:h-auto sm:w-24",
        )}
      >
        {action}
        {tone && (
          <div
            className={clx(
              "pointer-events-none absolute -bottom-4 -right-6 top-0 w-40 overflow-hidden sm:left-0 sm:w-auto",
              action && "sm:top-10",
            )}
          >
            <Dither
              tone={tone}
              origin="bottom-right"
              width={160}
              height={120}
            />
          </div>
        )}
      </div>
    )}
  </Container>
);
