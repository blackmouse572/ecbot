type TimelineMessage = { id: string; direction: string; dateSent: string };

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

/** Customer messages since our last reply, oldest first. */
export const unansweredMessages = <T extends TimelineMessage>(
  messages: T[],
) => {
  const lastOutbound = messages.map((m) => m.direction).lastIndexOf("OUTBOUND");

  return messages
    .slice(lastOutbound + 1)
    .filter((m) => m.direction === "INBOUND");
};
