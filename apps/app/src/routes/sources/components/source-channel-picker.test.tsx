import { render, screen } from "@testing-library/react";
import type { AccountListResponseDto } from "@repo/client";
import { describe, expect, it, vi } from "vitest";
import "@/i18n";
import { SourceChannelPicker } from "./source-channel-picker";

const account = (id: string, name: string, type: string) =>
  ({ id, name, type }) as unknown as AccountListResponseDto;

describe("SourceChannelPicker", () => {
  // DESIGN.md: a channel that can't carry a link yet is left out, not greyed.
  it("leaves out a channel whose links can't open a chat yet", () => {
    render(
      <SourceChannelPicker
        accounts={[
          account("fb", "Lumi Coffee", "FACEBOOK_PAGE"),
          account("zalo", "Lumi Zalo", "ZALO_PAGE"),
        ]}
        value=""
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("radio", { name: /Lumi Coffee/ })).toBeEnabled();
    expect(screen.queryByText("Lumi Zalo")).not.toBeInTheDocument();
  });
});
