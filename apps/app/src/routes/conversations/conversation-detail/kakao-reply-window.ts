// KakaoTalk has no push: each customer message brings one callback, usable
// once within 5 minutes (the API holds it 290 s). After a reply went out, or
// once the time ran out, nothing more can reach the customer until they
// write again.
export const KAKAO_REPLY_WINDOW_MS = 290_000;

export const isKakaoPlatform = (accountType?: string | null): boolean =>
  accountType === "KAKAO_CHANNEL";

type WindowMessage = {
  direction: "INBOUND" | "OUTBOUND";
  dateSent: string;
  status?: string | null;
};

/** Whether the reply to the customer's last message is used up or expired. */
export const isKakaoReplyWindowClosed = (
  messages: WindowMessage[],
  now: number,
): boolean => {
  let last = -1;
  messages.forEach((m, i) => {
    if (m.direction === "INBOUND") last = i;
  });
  if (last === -1) return true;
  if (now - new Date(messages[last].dateSent).getTime() > KAKAO_REPLY_WINDOW_MS)
    return true;
  // A failed send left the callback unused; anything else spent it.
  return messages
    .slice(last + 1)
    .some((m) => m.direction === "OUTBOUND" && m.status !== "FAILED");
};
