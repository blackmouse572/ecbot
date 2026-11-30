import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { SendRewriteActions } from "./send-rewrite-actions";

describe("SendRewriteActions", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("keeps the tones shut while the buttons are off", () => {
    const onRewrite = vi.fn();

    render(
      <SendRewriteActions tone="FRIENDLY" disabled onRewrite={onRewrite} />,
    );

    // A disabled button still gets pointer events in Chrome.
    fireEvent.pointerDown(screen.getByRole("button", { name: /Viết lại/ }), {
      button: 0,
      ctrlKey: false,
    });

    expect(screen.queryByRole("menu")).toBeNull();
  });
});
