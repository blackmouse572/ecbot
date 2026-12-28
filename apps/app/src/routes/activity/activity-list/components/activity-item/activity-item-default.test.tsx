import i18n from "@/i18n";
import type { ActivityListResponseDto } from "@repo/client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({ useMe: () => ({ user: { id: "me" } }) }));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "kunmart" }),
}));

const getSkill = vi.fn();
vi.mock("@/hooks/api/skills", () => ({
  useGetSkill: (...args: unknown[]) => getSkill(...args),
}));

import { ActivityItemDefault } from "./activity-item-default";

const activity = (
  subject: string,
  action: string,
  metadata: Record<string, unknown>,
) =>
  ({
    id: "a1",
    subject,
    action,
    metadata,
    by: { id: "u1", name: "Lan", email: "lan@example.com" },
    createdAt: new Date("2026-09-29T10:00:00Z").toISOString(),
  }) as unknown as ActivityListResponseDto;

const renderItem = (item: ActivityListResponseDto) =>
  render(
    <MemoryRouter>
      <ActivityItemDefault item={item} />
    </MemoryRouter>,
  ).container.textContent;

describe("ActivityItemDefault", () => {
  it("names the workspace that was created", () => {
    expect(
      renderItem(
        activity("WORKSPACE", "create", { id: "w1", name: "Kunmart" }),
      ),
    ).toContain("Lan\u00a0created workspace Kunmart");
  });

  it("says You, translated, for the signed-in user's own activity", async () => {
    const item = activity("WORKSPACE", "create", { id: "w1", name: "Kunmart" });
    (item as { by: { id: string } }).by.id = "me";
    expect(renderItem(item)).toContain("You\u00a0created workspace Kunmart");

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain("Bạn\u00a0đã tạo workspace Kunmart");
    await i18n.changeLanguage("en");
  });

  it("names the skill and agent when a skill is turned on or off", async () => {
    const metadata = {
      id: "s1",
      name: "Booking",
      skillId: "s1",
      chatbotId: "c1",
      chatbotName: "Moc",
    };
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault
          item={activity("SKILL", "chatbot_skill_enable", metadata)}
        />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain(
      "Lan\u00a0enabled skill Booking for agent Moc",
    );
    expect(
      container.querySelector('a[href="/kunmart/skills/s1"]'),
    ).not.toBeNull();

    await i18n.changeLanguage("vi");
    expect(
      renderItem(activity("SKILL", "chatbot_skill_disable", metadata)),
    ).toContain("Lan\u00a0đã tắt quy trình Booking cho agent Moc");
    await i18n.changeLanguage("en");
    expect(getSkill).not.toHaveBeenCalled();
  });

  // Older on and off rows stored ids only.
  it("looks up the skill name for an older on or off row", () => {
    getSkill.mockReturnValue({ skill: { id: "s1", name: "Booking" } });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault
          item={activity("SKILL", "chatbot_skill_enable", {
            skillId: "s1",
            chatbotId: "c1",
          })}
        />
      </MemoryRouter>,
    );
    expect(getSkill).toHaveBeenCalledWith("kunmart", "s1", { retry: false });
    expect(container.textContent).toContain(
      "Lan\u00a0enabled skill Booking for an agent",
    );
    expect(
      container.querySelector('a[href="/kunmart/skills/s1"]'),
    ).not.toBeNull();
  });

  it("says a skill when an older row's skill is gone", () => {
    getSkill.mockReturnValue({ skill: undefined });
    expect(
      renderItem(
        activity("SKILL", "chatbot_skill_disable", {
          skillId: "s1",
          chatbotId: "c1",
        }),
      ),
    ).toContain("Lan\u00a0disabled a skill for an agent");
  });

  // 09b: the log uses the sidebar's words, Quy trình and Kiến thức.
  it("calls skills and documents by their sidebar names in Vietnamese", async () => {
    await i18n.changeLanguage("vi");
    expect(
      renderItem(activity("SKILL", "delete", { id: "s1", name: "Đặt bàn" })),
    ).toContain("Lan\u00a0đã xóa quy trình Đặt bàn");
    expect(
      renderItem(
        activity("KNOWLEDGE_BASE", "delete", { id: "k1", name: "Menu.pdf" }),
      ),
    ).toContain("Lan\u00a0đã xóa kiến thức Menu.pdf");
    await i18n.changeLanguage("en");
  });

  it("shows only the time when the list already shows the day", () => {
    const item = activity("WORKSPACE", "create", { id: "w1", name: "Kunmart" });
    const text = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} timeOnly />
      </MemoryRouter>,
    ).container.textContent;
    expect(text).toMatch(/\d{2}:\d{2}$/);
  });

  it("names the object in the generic create message", () => {
    expect(
      renderItem(activity("CUSTOMER_TAG", "create", { id: "t1", name: "VIP" })),
    ).toContain("created VIP");
  });

  it("names the object in the generic delete message", () => {
    expect(
      renderItem(activity("CUSTOMER_TAG", "delete", { id: "t1", name: "VIP" })),
    ).toContain("deleted VIP");
  });

  // The audit log keeps only the invitation id, never the invitee email.
  it("says an invitation was sent, with no blank name", async () => {
    const item = activity("INVITATION", "invite_member", { id: "i1" });
    expect(renderItem(item)).toContain(
      "Lan\u00a0sent an invitation to join the workspace",
    );

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain(
      "Lan\u00a0đã gửi lời mời tham gia workspace",
    );
    await i18n.changeLanguage("en");
  });

  // #648: the invitee's own decline, logged with the invitation id only.
  it("says an invitation was declined, in both languages", async () => {
    const item = activity("INVITATION", "decline_invitation", { id: "i1" });
    expect(renderItem(item)).toContain(
      "Lan\u00a0declined an invitation to join the workspace",
    );

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain(
      "Lan\u00a0đã từ chối lời mời tham gia workspace",
    );
    await i18n.changeLanguage("en");
  });

  it("names the workspace a member joined", () => {
    expect(
      renderItem(
        activity("WORKSPACE", "join_workspace", { id: "w1", name: "Kunmart" }),
      ),
    ).toContain("joined workspace Kunmart");
  });

  it("names the customer a message was sent to, linked to the conversation", async () => {
    const item = activity("CONVERSATION", "create", {
      id: "c1",
      name: "Lan Nguyen",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain("sent a message to Lan Nguyen");
    expect(
      container.querySelector('a[href="/kunmart/conversations/c1"]'),
    ).not.toBeNull();

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain("đã gửi tin nhắn cho Lan Nguyen");
    await i18n.changeLanguage("en");
  });

  it("names the customer of an updated conversation", () => {
    expect(
      renderItem(
        activity("CONVERSATION", "update", { id: "c1", name: "Lan Nguyen" }),
      ),
    ).toContain("updated the conversation with Lan Nguyen");
  });

  it.each([
    ["no name", {}],
    ["a raw sender id", { name: "32b908a2-d449-49dc-a1f2-205fdc5abee2" }],
    ["a numeric platform id", { name: "24536128911234567" }],
  ])("says a customer instead of %s", (_, metadata) => {
    const text = renderItem(
      activity("CONVERSATION", "create", { id: "c1", ...metadata }),
    );
    expect(text).toContain("sent a message to a customer");
  });

  it("keeps a phone number used as the customer name", () => {
    expect(
      renderItem(
        activity("CONVERSATION", "create", { id: "c1", name: "84912345678" }),
      ),
    ).toContain("sent a message to 84912345678");
  });

  it.each([
    ["subscription_change_plan", "Changed the subscription plan"],
    ["subscription_cancel", "Cancelled the subscription"],
    ["subscription_resume", "Resumed the subscription"],
  ])("labels a PLAN %s activity", (action, message) => {
    expect(renderItem(activity("PLAN", action, {}))).toContain(message);
  });

  it("labels a PLAN plan change in vi", async () => {
    await i18n.changeLanguage("vi");
    expect(
      renderItem(activity("PLAN", "subscription_change_plan", {})),
    ).toContain("đã thay đổi gói đăng ký");
    await i18n.changeLanguage("en");
  });

  it.each([
    ["conversation_takeover", "took over the conversation with Lan Nguyen"],
    ["conversation_bot_resumed", "handed Lan Nguyen back to the bot"],
    ["conversation_resolved", "resolved the conversation with Lan Nguyen"],
    ["conversation_reopened", "reopened the conversation with Lan Nguyen"],
  ])("labels a CONVERSATION %s activity", (action, message) => {
    expect(
      renderItem(
        activity("CONVERSATION", action, { id: "c1", name: "Lan Nguyen" }),
      ),
    ).toContain(message);
  });

  it("names the bot for a handoff it raised", async () => {
    const item = {
      ...activity("CONVERSATION", "conversation_handoff", {
        id: "c1",
        name: "Lan Nguyen",
        reason: "tag_trigger",
      }),
      by: null,
    } as unknown as ActivityListResponseDto;
    expect(renderItem(item)).toContain(
      "Bot\u00a0handed Lan Nguyen over to the team",
    );

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain(
      "Bot\u00a0đã chuyển Lan Nguyen cho nhân viên",
    );
    await i18n.changeLanguage("en");
  });

  // #754: tagging logged as CUSTOMER create/delete with the tag id as name.
  it("says a tag was applied to the customer, with both names and a link", async () => {
    const item = activity("CUSTOMER", "update", {
      id: "c1",
      name: "Lan Nguyen",
      kind: "tag_apply",
      tagName: "VIP",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain(
      "Lan\u00a0tagged Lan Nguyen with VIP",
    );
    expect(
      container.querySelector('a[href="/kunmart/customers/c1"]'),
    ).not.toBeNull();

    await i18n.changeLanguage("vi");
    expect(renderItem(item)).toContain(
      "Lan\u00a0đã gắn nhãn VIP cho Lan Nguyen",
    );
    await i18n.changeLanguage("en");
  });

  it("says a tag was removed from the customer", () => {
    const item = activity("CUSTOMER", "delete", {
      id: "c1",
      name: "Lan Nguyen",
      kind: "tag_remove",
      tagName: "VIP",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain(
      "Lan\u00a0removed tag VIP from Lan Nguyen",
    );
    expect(
      container.querySelector('a[href="/kunmart/customers/c1"]'),
    ).not.toBeNull();
  });

  it("says a tag itself was deleted, without linking a customer", () => {
    const item = activity("CUSTOMER", "delete", {
      id: "t1",
      name: "VIP",
      kind: "tag_delete",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain("Lan\u00a0deleted tag VIP");
    expect(
      container.querySelector('a[href^="/kunmart/customers/"]'),
    ).toBeNull();
  });

  it("links a tool install to its marketplace page", () => {
    const item = activity("TOOL", "tool_start_install", {
      id: "kiotviet",
      name: "KiotViet",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain(
      "Lan\u00a0started installing tool KiotViet",
    );
    expect(
      container.querySelector('a[href="/kunmart/tools/marketplace/kiotviet"]'),
    ).not.toBeNull();
  });

  it("links an enabled tool to its detail page", () => {
    const item = activity("TOOL", "chatbot_tool_enable", {
      id: "tool-1",
      name: "KiotViet",
      kind: "tool",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain(
      "Lan\u00a0enabled tool KiotViet for an agent",
    );
    expect(
      container.querySelector('a[href="/kunmart/tools/tool-1"]'),
    ).not.toBeNull();
  });

  // `TOOL:update` could carry a chat-tool row id on old rows; no kind, no link.
  it("does not link a tool row whose id is not a tool id", () => {
    const item = activity("TOOL", "update", {
      id: "chatbot-tool-row-1",
      name: "Orders",
    });
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={item} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain("Lan\u00a0updated Orders");
    expect(container.querySelector('a[href^="/kunmart/tools/"]')).toBeNull();
  });

  // Old rows stored the customer/tag id as the name; never print a raw id.
  it("says a customer instead of a raw id in a customer activity", () => {
    expect(
      renderItem(
        activity("CUSTOMER", "delete", {
          id: "c1",
          name: "32b908a2-d449-49dc-a1f2-205fdc5abee2",
        }),
      ),
    ).toContain("deleted a customer");
  });
});

describe("ActivityItemDefault avatar", () => {
  afterEach(() => vi.unstubAllGlobals());

  // jsdom never loads images, so Radix would only show the initial.
  class LoadedImage extends EventTarget {
    complete = true;
    naturalWidth = 1;
    src = "";
  }

  const avatarUrl = "https://api.dicebear.com/10.x/thumbs/svg?seed=lan";
  const withAvatar = () => {
    const item = activity("WORKSPACE", "create", { id: "w1", name: "Kunmart" });
    (item as { by: Record<string, unknown> }).by.avatar = avatarUrl;
    return item;
  };

  it("shows the member's own picture", () => {
    vi.stubGlobal("Image", LoadedImage);
    const { container } = render(
      <MemoryRouter>
        <ActivityItemDefault item={withAvatar()} />
      </MemoryRouter>,
    );
    expect(container.querySelector(`img[src="${avatarUrl}"]`)).not.toBeNull();
  });

  it("opens the member's details when the avatar is hovered", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ActivityItemDefault item={withAvatar()} />
      </MemoryRouter>,
    );
    expect(screen.queryByText("lan@example.com")).toBeNull();

    await user.hover(screen.getByText("L"));

    expect(await screen.findByText("lan@example.com")).toBeInTheDocument();
  });
});
