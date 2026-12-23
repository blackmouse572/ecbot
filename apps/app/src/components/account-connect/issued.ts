/** What the server minted for an eccho-issued channel, shown once. */
export type Issued =
  | {
      kind: "API_CHANNEL";
      accountKey: string;
      signingSecret: string;
      callbackUrl: string;
    }
  | { kind: "WEBSITE_WIDGET"; widgetKey: string }
  | { kind: "KAKAO_CHANNEL"; skillUrl: string };
