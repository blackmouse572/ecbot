import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnablePostingButton } from "./enable-posting-button";

const link = vi.fn();
const preview = vi.fn();
const confirm = vi.fn();
vi.mock("@/hooks/api/accounts", () => ({
  useLinkAccount: () => ({ mutateAsync: link, isPending: false }),
  usePreviewAccountLink: () => ({ mutateAsync: preview, isPending: false }),
  useConfirmAccountLink: () => ({ mutateAsync: confirm, isPending: false }),
}));

const oauth = vi.hoisted(() => ({
  onSuccess: undefined as undefined | ((d: { code: string }) => Promise<void>),
}));
vi.mock("@/hooks/use-oauth-login", () => ({
  useOAuthLogin: (
    _platform: string,
    props: { onSuccess: (d: { code: string }) => Promise<void> },
  ) => {
    oauth.onSuccess = props.onSuccess;
    return { handleLinkClick: vi.fn() };
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const target = { accountName: "Mộc Skincare" } as A;

beforeEach(() => {
  link.mockReset();
  preview.mockReset().mockResolvedValue({ selectionId: "sel-1" });
  confirm.mockReset().mockResolvedValue({});
});

describe("EnablePostingButton", () => {
  it("refreshes only the Facebook Pages already connected, never adds the others", async () => {
    render(<EnablePostingButton target={target} platform="FACEBOOK_ACCOUNT" />);
    await userEvent.click(
      screen.getByRole("button", { name: "marketing.posts.enable.action" }),
    );

    await oauth.onSuccess?.({ code: "FBcode" });

    expect(preview).toHaveBeenCalledWith({
      code: "FBcode",
      platform: "FACEBOOK_ACCOUNT",
    });
    expect(confirm).toHaveBeenCalledWith({
      selectionId: "sel-1",
      externalIds: [],
    });
    expect(link).not.toHaveBeenCalled();
  });

  it("links an Instagram sign-in as before", async () => {
    render(
      <EnablePostingButton target={target} platform="INSTAGRAM_ACCOUNT" />,
    );

    await oauth.onSuccess?.({ code: "IGcode" });

    expect(link).toHaveBeenCalledWith({
      code: "IGcode",
      platform: "INSTAGRAM_ACCOUNT",
    });
    expect(preview).not.toHaveBeenCalled();
  });
});
