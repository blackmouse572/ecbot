type TimelineMessage = {
  id: string;
  direction: string;
  dateSent: string;
  status?: string;
};

/** The message the handover brief sits after: the last one sent at or before
 *  the handover. "" when that message is not loaded, so the brief sits on top. */
export const briefAnchorId = (
  messages: TimelineMessage[],
  handoffAt: string,
) => {
  const at = new Date(handoffAt).getTime();

  return (
    [...messages].reverse().find((m) => new Date(m.dateSent).getTime() <= at)
      ?.id ?? ""
  );
};

/** Customer messages since our last reply, oldest first. A failed send
 *  never reached the customer, so it is not a reply. */
export const unansweredMessages = <T extends TimelineMessage>(
  messages: T[],
) => {
  let lastReply = messages.length - 1;
  while (
    lastReply >= 0 &&
    !(
      messages[lastReply].direction === "OUTBOUND" &&
      messages[lastReply].status !== "FAILED"
    )
  ) {
    lastReply--;
  }

  return messages.slice(lastReply + 1).filter((m) => m.direction === "INBOUND");
};
