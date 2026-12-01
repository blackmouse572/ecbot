import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { MessagePreview } from "./message-preview";

const buttons = [
  { label: "Nhận mã", kind: "REPLY", value: "Mã của bạn là LUMI10" },
  { label: "Xem sản phẩm", kind: "URL", value: "lumi.vn/serum-c" },
] as const;

const pick = (name: string) =>
  // Radix tabs switch on a left mouse press.
  fireEvent.mouseDown(screen.getByRole("tab", { name: new RegExp(name) }), {
    button: 0,
  });

describe("MessagePreview", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("shows the message as each channel's chat shows it", () => {
    render(<MessagePreview text="Chào {name}" buttons={[...buttons]} />);

    const preview = screen.getByTestId("message-preview");
    expect(preview.dataset.channel).toBe("FACEBOOK_PAGE");
    expect(screen.getByText("Nhận mã")).toBeTruthy();

    // Without buttons the channels still look different: the chat changes.
    pick("Instagram");
    expect(preview.dataset.channel).toBe("INSTAGRAM_PAGE");
    expect(screen.getByText("Nhận mã")).toBeTruthy();

    pick("Zalo");
    expect(preview.dataset.channel).toBe("ZALO_PAGE");
    expect(screen.queryByText("Nhận mã")).toBeNull();
    expect(screen.getByText("Xem sản phẩm: lumi.vn/serum-c")).toBeTruthy();
  });
});
