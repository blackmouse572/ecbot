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

export type KakaoReplyWindow =
  /** One reply can still go out, until `deadline` (epoch ms). */
  | { state: "open"; deadline: number }
  /** A reply already went out to the customer's last message. */
  | { state: "used" }
  /** Nobody answered the message sent at `since` in time. */
  | { state: "expired"; since: string }
  /** The customer never wrote. */
  | { state: "none" };

/** Where the reply to the customer's last KakaoTalk message stands. */
export const kakaoReplyWindow = (
  messages: WindowMessage[],
  now: number,
): KakaoReplyWindow => {
  let last = -1;
  messages.forEach((m, i) => {
    if (m.direction === "INBOUND") last = i;
  });
  if (last === -1) return { state: "none" };

  // A failed send left the callback unused; anything else spent it.
  const used = messages
    .slice(last + 1)
    .some((m) => m.direction === "OUTBOUND" && m.status !== "FAILED");
  if (used) return { state: "used" };

  const since = messages[last].dateSent;
  const deadline = new Date(since).getTime() + KAKAO_REPLY_WINDOW_MS;
  return now < deadline
    ? { state: "open", deadline }
    : { state: "expired", since };
};
