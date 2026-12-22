import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccountKakaoChannelSection } from "./account-kakao-channel-section";

const { skill } = vi.hoisted(() => ({
  skill: vi.fn(),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useKakaoSkillUrl: skill,
}));

const kakao = { id: "acc-1", type: "KAKAO_CHANNEL" } as never;

describe("AccountKakaoChannelSection", () => {
  it("shows the skill URL to copy and the Open Builder steps", () => {
    skill.mockReturnValue({
      data: { id: "acc-1", skillUrl: "https://api.example.com/kakao/k/s" },
      isError: false,
    });
    render(<AccountKakaoChannelSection item={kakao} />);

    expect(screen.getByTestId("skill-url")).toHaveTextContent(
      "https://api.example.com/kakao/k/s",
    );
    expect(screen.getByRole("button", { name: "Copy URL" })).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("offers a retry when the skill URL can't be loaded", () => {
    const refetch = vi.fn();
    skill.mockReturnValue({ data: undefined, isError: true, refetch });
    render(<AccountKakaoChannelSection item={kakao} />);

    expect(
      screen.getByText("Couldn't load the Skill URL. Please try again."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Copy URL" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("renders nothing for other channels and doesn't fetch", () => {
    skill.mockReturnValue({ data: undefined, isError: false });
    const { container } = render(
      <AccountKakaoChannelSection
        item={{ id: "acc-2", type: "TELEGRAM_BOT" } as never}
      />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(skill).toHaveBeenLastCalledWith("acc-2", false);
  });
});
