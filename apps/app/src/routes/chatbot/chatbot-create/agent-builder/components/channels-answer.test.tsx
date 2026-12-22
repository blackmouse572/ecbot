import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChannelsAnswer } from "./channels-answer";

const question = { leadKey: "agentBuilder.ui.skipped" } as never;

describe("ChannelsAnswer", () => {
  it("names a channel the builder has no choice for by its app label, not its type", () => {
    render(
      <ChannelsAnswer
        question={question}
        linkedAccounts={[
          { id: "acc-1", type: "KAKAO_CHANNEL", name: "Shop Kakao" },
        ]}
        channels={[]}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent(
      "Shop Kakao (KakaoTalk)",
    );
    expect(screen.getByRole("button")).not.toHaveTextContent("KAKAO_CHANNEL");
  });
});
