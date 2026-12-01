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

    pick("Instagram");
    expect(preview.dataset.channel).toBe("INSTAGRAM_PAGE");
    expect(screen.getByText("Nhận mã")).toBeTruthy();

    pick("Zalo");
    expect(preview.dataset.channel).toBe("ZALO_PAGE");
    expect(screen.queryByText("Nhận mã")).toBeNull();
    expect(screen.getByText("Xem sản phẩm: lumi.vn/serum-c")).toBeTruthy();
  });

  it("draws each channel differently even without buttons", () => {
    render(<MessagePreview text="Chào {name}" buttons={[]} />);

    const look = () => ({
      chat: screen.getByTestId("message-preview").className,
      bubble: screen.getByText("Chào Ngọc Anh").className,
    });
    const facebook = look();
    pick("Instagram");
    const instagram = look();
    pick("Zalo");
    const zalo = look();

    expect(instagram.bubble).not.toBe(facebook.bubble);
    expect(zalo.bubble).not.toBe(facebook.bubble);
    expect(zalo.chat).not.toBe(facebook.chat);
  });
});
