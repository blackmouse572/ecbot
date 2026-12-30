import { clx } from "@medusajs/ui";
import { Message, MessageContent } from "@repo/ui/common-components";
import type { FC, ReactNode } from "react";

type Props = {
  /** The assistant's ask on the left; left out when inline. */
  ask: ReactNode;
  /** L4: inside a learned draft's table row, without chat bubbles. */
  inline?: boolean;
  askClassName?: string;
  cardClassName?: string;
  children: ReactNode;
};

/** A question turn's chat frame: the ask, then the answer card on the right. */
export const TurnFrame: FC<Props> = ({
  ask,
  inline,
  askClassName,
  cardClassName,
  children,
}) =>
  inline ? (
    <div className={clx("w-full", cardClassName)}>{children}</div>
  ) : (
    <>
      <Message from="assistant" className={askClassName}>
        <MessageContent>{ask}</MessageContent>
      </Message>
      <Message
        from="user"
        variant="outline"
        className={clx("w-full", cardClassName)}
      >
        <MessageContent className="w-full max-w-full">
          {children}
        </MessageContent>
      </Message>
    </>
  );
