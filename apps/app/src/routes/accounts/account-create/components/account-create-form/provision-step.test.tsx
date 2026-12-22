import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProvisionStep } from "./provision-step";

const { provisionKakao } = vi.hoisted(() => ({ provisionKakao: vi.fn() }));

vi.mock("@/hooks/api/accounts", () => ({
  useProvisionApiChannel: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useProvisionWebsiteWidget: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useProvisionKakao: () => ({ mutateAsync: provisionKakao, isPending: false }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));

describe("ProvisionStep: name placeholder (#257)", () => {
  it.each([
    [
      "WEBSITE_WIDGET",
      "accounts.create.provision.websiteWidget.namePlaceholder",
    ],
    ["API_CHANNEL", "accounts.create.provision.apiChannel.namePlaceholder"],
    ["KAKAO_CHANNEL", "accounts.kakao.namePlaceholder"],
  ] as const)("gives %s its own example name", (platform, placeholder) => {
    render(
      <ProvisionStep platform={platform} onBack={vi.fn()} onIssued={vi.fn()} />,
    );
    expect(screen.getByPlaceholderText(placeholder)).toBeInTheDocument();
  });
});

describe("ProvisionStep: KakaoTalk", () => {
  it("warns about the 5-minute reply limit before the channel is created", () => {
    render(
      <ProvisionStep
        platform="KAKAO_CHANNEL"
        onBack={vi.fn()}
        onIssued={vi.fn()}
      />,
    );
    expect(screen.getByText("accounts.kakao.notice")).toBeInTheDocument();
    expect(screen.getByText("accounts.kakao.needs.title")).toBeInTheDocument();
  });

  it("hands the skill URL to the wizard once the channel is created", async () => {
    provisionKakao.mockResolvedValue({
      id: "acc-1",
      skillUrl: "https://api.example.com/public/webhooks/kakao/k/s",
    });
    const onIssued = vi.fn();
    render(
      <ProvisionStep
        platform="KAKAO_CHANNEL"
        onBack={vi.fn()}
        onIssued={onIssued}
      />,
    );

    fireEvent.change(
      screen.getByPlaceholderText("accounts.kakao.namePlaceholder"),
      { target: { value: " Shop Kakao " } },
    );
    const create = screen.getByRole("button", {
      name: "accounts.create.provision.cta",
    });
    await waitFor(() => expect(create).toBeEnabled());
    fireEvent.click(create);

    await waitFor(() =>
      expect(onIssued).toHaveBeenCalledWith(
        {
          kind: "KAKAO_CHANNEL",
          skillUrl: "https://api.example.com/public/webhooks/kakao/k/s",
        },
        { id: "acc-1", type: "KAKAO_CHANNEL", name: "Shop Kakao" },
      ),
    );
    expect(provisionKakao).toHaveBeenCalledWith({ name: "Shop Kakao" });
  });
});
