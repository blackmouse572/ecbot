import { TooltipProvider } from "@medusajs/ui";
import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The @repo/ui components (Popover-driven EmojiPicker etc.) omit `import
// React` and rely on the app's Vite React plugin (automatic JSX runtime),
// which the standalone vitest config doesn't load — expose React globally
// so their classic-runtime JSX (`React.createElement`) resolves.
globalThis.React = React;

// `frimousse` fetches its emoji dataset from a CDN, which is unusable in
// jsdom — stub the pieces `EmojiPicker` (packages/ui) renders.
vi.mock("frimousse", () => ({
  EmojiPicker: {
    Root: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
    Search: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
      <input {...props} />
    ),
    Viewport: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
    Loading: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
    Empty: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
    List: () => <div data-testid="emoji-list" />,
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

import { MessageBubble } from "./message-bubble";

// The app mounts one TooltipProvider at its root; the bubble's time needs it.
const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: TooltipProvider });

const baseMessage = {
  id: "msg-1",
  direction: "INBOUND" as const,
  authorType: "USER" as const,
  authorId: "user-1",
  text: "hello",
  dateSent: "2026-01-01T00:00:00Z",
  createdAt: "2026-01-01T00:00:00Z",
};

describe("MessageBubble reactions", () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    // Radix Popover relies on pointer capture APIs jsdom doesn't implement.
    window.HTMLElement.prototype.hasPointerCapture = vi
      .fn()
      .mockReturnValue(false);
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();
    window.HTMLElement.prototype.setPointerCapture = vi.fn();
    window.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
    // Base UI's Popover positions with floating-ui, which observes the anchor.
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  it("renders reaction chips grouped by emoji with counts, highlighting the operator's own reaction", () => {
    render(
      <MessageBubble
        message={
          {
            ...baseMessage,
            reactions: [
              {
                emoji: "👍",
                actorType: "customer",
                actorId: "cust-1",
                at: "2026-01-01T00:00:01Z",
              },
              {
                emoji: "👍",
                actorType: "operator",
                actorId: "op-1",
                at: "2026-01-01T00:00:02Z",
              },
              {
                emoji: "⭐",
                actorType: "customer",
                actorId: "cust-1",
                at: "2026-01-01T00:00:03Z",
              },
            ],
          } as A
        }
        currentOperatorId="op-1"
        canUnreact
      />,
    );

    // Grouped by emoji: 👍 has count 2, ⭐ has count 1.
    const thumbsChip = screen.getByText("👍").closest("button");
    expect(thumbsChip).not.toBeNull();
    expect(thumbsChip).toHaveTextContent("2");
    expect(thumbsChip).toHaveClass("bg-ui-bg-interactive");

    const starChip = screen.getByText("⭐").closest("button");
    expect(starChip).not.toBeNull();
    expect(starChip).toHaveTextContent("1");
    expect(starChip).not.toHaveClass("bg-ui-bg-interactive");
  });

  it("toggles the operator's reaction to unreact when clicking a chip they're part of", async () => {
    const onReact = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <MessageBubble
        message={
          {
            ...baseMessage,
            reactions: [
              {
                emoji: "👍",
                actorType: "operator",
                actorId: "op-1",
                at: "2026-01-01T00:00:01Z",
              },
            ],
          } as A
        }
        currentOperatorId="op-1"
        canUnreact
        onReact={onReact}
      />,
    );

    const thumbsChip = screen.getByText("👍").closest("button")!;
    await user.click(thumbsChip);

    expect(onReact).toHaveBeenCalledWith("msg-1", "👍", "unreact");
  });

  it("treats another staff member's reaction as the page's own: clicking it takes it back", async () => {
    const onReact = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <MessageBubble
        message={
          {
            ...baseMessage,
            reactions: [
              {
                emoji: "👍",
                actorType: "operator",
                actorId: "op-2",
                at: "2026-01-01T00:00:01Z",
              },
            ],
          } as A
        }
        currentOperatorId="op-1"
        canUnreact
        onReact={onReact}
      />,
    );

    await user.click(screen.getByText("👍").closest("button")!);

    expect(onReact).toHaveBeenCalledWith("msg-1", "👍", "unreact");
  });

  it("can't take back or change the page's reaction where the channel can't unreact (Zalo)", async () => {
    const onReact = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <MessageBubble
        message={
          {
            ...baseMessage,
            reactions: [
              {
                emoji: "👍",
                actorType: "operator",
                actorId: "op-1",
                at: "2026-01-01T00:00:01Z",
              },
            ],
          } as A
        }
        currentOperatorId="op-1"
        canReact
        canUnreact={false}
        onReact={onReact}
      />,
    );

    expect(screen.getByText("👍").closest("button")).toBeNull();
    await user.click(screen.getByText("👍"));
    expect(onReact).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", {
        name: "conversations.reactions.addReaction",
      }),
    ).toBeNull();
  });

  it("opens the quick-react popup from the trigger, and reacting calls onReact", async () => {
    const onReact = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <MessageBubble
        message={{ ...baseMessage, reactions: [] } as A}
        currentOperatorId="op-1"
        canReact
        onReact={onReact}
      />,
    );

    // Quick reactions live inside the popup, so they only exist once it's open.
    expect(screen.queryByText("😁")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "conversations.reactions.addReaction",
      }),
    );

    const quickReact = screen.getByText("😁").closest("button")!;
    await user.click(quickReact);

    expect(onReact).toHaveBeenCalledWith("msg-1", "😁", "react");
  });

  it("opens the full emoji picker from the plus button nested in the quick-react popup", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <MessageBubble
        message={{ ...baseMessage, reactions: [] } as A}
        currentOperatorId="op-1"
        canReact
        onReact={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "conversations.reactions.addReaction",
      }),
    );
    expect(
      screen.queryByPlaceholderText("general.emojiSearch"),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "conversations.reactions.more" }),
    );

    expect(
      screen.getByPlaceholderText("general.emojiSearch"),
    ).toBeInTheDocument();
  });

  it("shows a disabled, policy-blocked affordance (no picker) when the reaction window is closed", async () => {
    const onReact = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    render(
      <TooltipProvider>
        <MessageBubble
          message={{ ...baseMessage, reactions: [] } as A}
          currentOperatorId="op-1"
          canReact
          reactionWindowClosed
          onReact={onReact}
        />
      </TooltipProvider>,
    );

    // The interactive picker trigger is not offered...
    expect(
      screen.queryByRole("button", {
        name: "conversations.reactions.addReaction",
      }),
    ).not.toBeInTheDocument();

    // ...instead a disabled affordance is shown, and clicking it does nothing.
    const blocked = screen.getByRole("button", {
      name: "conversations.reactions.windowClosed",
    });
    await user.click(blocked);
    expect(onReact).not.toHaveBeenCalled();
  });

  it("does not render the react affordance when canReact is false", () => {
    render(
      <MessageBubble
        message={{ ...baseMessage, reactions: [] } as A}
        currentOperatorId="op-1"
        canReact={false}
        onReact={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: "conversations.reactions.addReaction",
      }),
    ).not.toBeInTheDocument();
  });
});

describe("MessageBubble images", () => {
  it("renders image attachments as images, without an empty text bubble", () => {
    const { container } = render(
      <TooltipProvider>
        <MessageBubble
          message={
            {
              ...baseMessage,
              direction: "OUTBOUND",
              authorType: "BOT",
              text: "",
              attachments: [
                { type: "image", url: "https://cdn/shirt.jpg" },
                { type: "image" },
                { type: "video", url: "https://cdn/v.mp4" },
              ],
            } as React.ComponentProps<typeof MessageBubble>["message"]
          }
        />
      </TooltipProvider>,
    );

    const images = screen.getAllByRole("img", { name: "conversations.image" });
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute("src", "https://cdn/shirt.jpg");
    expect(container.querySelector(".whitespace-pre-wrap")).toBeNull();
  });
});

describe("MessageBubble look", () => {
  const renderBubble = (
    message: Partial<React.ComponentProps<typeof MessageBubble>["message"]> &
      Record<string, unknown>,
  ) =>
    render(
      <TooltipProvider>
        <MessageBubble
          message={
            { ...baseMessage, ...message } as React.ComponentProps<
              typeof MessageBubble
            >["message"]
          }
        />
      </TooltipProvider>,
    );

  it("gives the customer, the bot and an operator their own bubble", () => {
    const tone = (message: Record<string, unknown>) => {
      const { unmount } = renderBubble(message);
      const bubble = screen.getByText("hello");
      const cls = bubble.className;
      unmount();
      return cls;
    };
    expect(tone({})).toContain("chat-bubble--customer");
    expect(tone({ direction: "OUTBOUND", authorType: "BOT" })).toContain(
      "chat-bubble--bot",
    );
    expect(tone({ direction: "OUTBOUND", authorType: "OPERATOR" })).toContain(
      "chat-bubble--operator",
    );
  });

  it("shows a bot reply's saved tool calls as the tool timeline", () => {
    renderBubble({
      direction: "OUTBOUND",
      authorType: "BOT",
      author: { id: "bot-1", name: "Parker Support" },
      toolCalls: [
        {
          invocationId: "a",
          toolName: "Shopify",
          actionName: "get_order",
          args: { order: "10482" },
          status: "success",
          result: { status: "shipped" },
          durationMs: 274,
          kind: "mcp",
        },
      ],
    });
    // The turn opens with the expanded tool list, above the sender line.
    const step = screen.getByRole("button", {
      name: /chatbot\.chat\.trace\.called get_order Shopify 274ms/,
    });
    const sender = screen.getByText("Parker Support");
    expect(
      step.compareDocumentPosition(sender) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("chatbot.chat.trace.done")).toBeInTheDocument();
  });
});

// #286: a channel reply shows what the agent did, like the owner preview.
describe("MessageBubble agent activity", () => {
  const botMessage = {
    ...baseMessage,
    direction: "OUTBOUND" as const,
    authorType: "BOT" as const,
    authorId: "bot-1",
    text: "Refunds take 5 days.",
  };

  it("shows a knowledge search with its source links, even with no tool calls", () => {
    render(
      <TooltipProvider>
        <MessageBubble
          message={{
            ...botMessage,
            knowledgeCount: 2,
            sources: [
              {
                id: "KB-1",
                title: "Refund policy",
                sourceUrl: "https://shop.vn/refunds",
              },
              { id: "KB-2", title: "FAQ" },
            ],
          }}
        />
      </TooltipProvider>,
    );

    expect(
      screen.getByText("chatbot.chat.trace.knowledgeStep"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("KB-1 · Refund policy").closest("a"),
    ).toHaveAttribute("href", "https://shop.vn/refunds");
    expect(screen.getByText("KB-2 · FAQ")).toBeInTheDocument();
  });

  it("shows no trace for a reply where the agent did nothing", () => {
    render(
      <TooltipProvider>
        <MessageBubble message={botMessage} />
      </TooltipProvider>,
    );

    expect(
      screen.queryByText("chatbot.chat.trace.knowledgeStep"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("chatbot.chat.sources.label"),
    ).not.toBeInTheDocument();
  });
});

describe("MessageBubble inbound message kinds", () => {
  const renderInbound = (message: Record<string, unknown>) =>
    render(
      <TooltipProvider>
        <MessageBubble
          message={
            { ...baseMessage, text: "", ...message } as React.ComponentProps<
              typeof MessageBubble
            >["message"]
          }
        />
      </TooltipProvider>,
    );

  it("draws a sticker small and without a bubble", () => {
    const { container } = renderInbound({
      attachments: [{ type: "sticker", url: "https://s3/like.webp" }],
    });

    const sticker = screen.getByRole("img", { name: "conversations.sticker" });
    expect(sticker).toHaveAttribute("src", "https://s3/like.webp");
    expect(container.querySelector(".chat-bubble")).toBeNull();
  });

  it("shows a sticker's emoji when it has no image", () => {
    renderInbound({ attachments: [{ type: "sticker", emoji: "😂" }] });

    expect(
      screen.getByRole("img", { name: "conversations.sticker" }),
    ).toHaveTextContent("😂");
  });

  it("shows the quoted message above the reply, linked to it", () => {
    renderInbound({
      text: "lấy cái này",
      replyTo: { kind: "message", messageId: "m-9", text: "Hộp tulip 500k" },
    });

    const quote = screen.getByRole("link", { name: /Hộp tulip 500k/ });
    expect(quote).toHaveAttribute("href", "#msg-m-9");
    expect(screen.getByText("conversations.quote.yours")).toBeInTheDocument();
    expect(quote.compareDocumentPosition(screen.getByText("lấy cái này"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("shows the post a comment sits under, linked to it on the platform", () => {
    renderInbound({
      text: "Kỹ thuật này ứng dụng như nào vậy ta?",
      replyTo: {
        kind: "post",
        author: "black_mouse572",
        text: "AI Keyword 101: Steering",
        url: "https://www.threads.com/@black_mouse572/post/A",
        comments: [{ author: "linh.ng", text: "Ecbot có làm được không?" }],
      },
    });

    expect(screen.getByText("conversations.quote.post")).toBeInTheDocument();
    const post = screen.getByText("AI Keyword 101: Steering");
    expect(screen.getByText(/Ecbot có làm được không\?/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /conversations.quote.openPost/ }),
    ).toHaveAttribute("href", "https://www.threads.com/@black_mouse572/post/A");
    expect(
      post.compareDocumentPosition(
        screen.getByText("Kỹ thuật này ứng dụng như nào vậy ta?"),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("folds a long comment chain to its last two comments", async () => {
    renderInbound({
      text: "@ecbot.dev giúp với",
      replyTo: {
        kind: "post",
        author: "shop",
        text: "Sale 50%",
        comments: [
          { author: "a", text: "một" },
          { author: "b", text: "hai" },
          { author: "c", text: "ba" },
          { author: "d", text: "bốn" },
        ],
      },
    });

    expect(screen.queryByText(/một/)).toBeNull();
    expect(screen.queryByText(/hai/)).toBeNull();
    expect(screen.getByText(/ba/)).toBeInTheDocument();
    expect(screen.getByText(/bốn/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "conversations.quote.moreComments" }),
    );
    expect(screen.getByText(/một/)).toBeInTheDocument();
    expect(screen.getByText(/hai/)).toBeInTheDocument();
  });

  it("names a post it could not read", () => {
    renderInbound({ text: "giá?", replyTo: { kind: "post" } });

    expect(
      screen.getByText("conversations.quote.unknownPost"),
    ).toBeInTheDocument();
  });

  it("shows a post with no author without an empty @", () => {
    renderInbound({
      text: "giá?",
      replyTo: { kind: "post", text: "Sale 50% hôm nay" },
    });

    expect(
      screen.getByText("conversations.quote.unknownPost"),
    ).toBeInTheDocument();
    expect(screen.getByText("Sale 50% hôm nay")).toBeInTheDocument();
  });

  it("shows the story a reply answers", () => {
    renderInbound({
      text: "giá sao ạ",
      replyTo: { kind: "story" },
      attachments: [{ type: "story", url: "https://s3/story.jpg" }],
    });

    const story = screen.getByRole("img", {
      name: "conversations.attachment.storyReply",
    });
    expect(story).toHaveAttribute("src", "https://s3/story.jpg");
    expect(story.compareDocumentPosition(screen.getByText("giá sao ạ"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("shows a voice message or video the platform no longer serves as expired", () => {
    const { container } = renderInbound({
      attachments: [
        { type: "audio", url: "https://cdn/old.mp4" },
        { type: "video", url: "https://cdn/old-v.mp4" },
      ],
    });

    fireEvent.error(container.querySelector("audio")!);
    fireEvent.error(container.querySelector("video")!);

    expect(container.querySelector("audio")).toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(
      screen.getByText("conversations.attachment.voiceExpired"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("conversations.attachment.videoExpired"),
    ).toBeInTheDocument();
  });

  it("says when the bot chose not to reply, and why", () => {
    renderInbound({
      attachments: [{ type: "sticker", emoji: "👍" }],
      noReply: { reason: "customer said ok" },
    });

    expect(screen.getByText("conversations.noReply.label")).toBeInTheDocument();
    expect(screen.getByText("customer said ok")).toBeInTheDocument();
  });

  it("links the map a shared location points to", () => {
    renderInbound({
      attachments: [{ type: "location", url: "https://maps/q=1" }],
    });

    expect(
      screen.getByRole("link", { name: "conversations.attachment.location" }),
    ).toHaveAttribute("href", "https://maps/q=1");
  });

  it("plays voice and video, and links files and shared posts", () => {
    const { container } = renderInbound({
      attachments: [
        { type: "audio", url: "https://cdn/a.mp4" },
        { type: "video", url: "https://cdn/v.mp4" },
        { type: "file", url: "https://cdn/f.pdf" },
        { type: "share", url: "https://ig/reel/1" },
        { type: "audio" },
      ],
    });

    expect(container.querySelector("audio")).toHaveAttribute(
      "src",
      "https://cdn/a.mp4",
    );
    expect(container.querySelector("video")).toHaveAttribute(
      "src",
      "https://cdn/v.mp4",
    );
    expect(
      screen.getByRole("link", { name: "conversations.attachment.file" }),
    ).toHaveAttribute("href", "https://cdn/f.pdf");
    expect(
      screen.getByRole("link", { name: "conversations.attachment.share" }),
    ).toHaveAttribute("href", "https://ig/reel/1");
    // A voice message with no link still says what arrived.
    expect(
      screen.getByText("conversations.attachment.voice"),
    ).toBeInTheDocument();
  });
});

// #257: a website visitor's messages were signed with their raw UUID.
describe("MessageBubble customer name", () => {
  it("signs the customer's messages with the name the inbox shows", () => {
    render(
      <TooltipProvider>
        <MessageBubble
          message={
            {
              ...baseMessage,
              author: { id: "2559b020-b33f", name: "2559b020-b33f" },
            } as never
          }
          senderName="Khách website #2559"
        />
      </TooltipProvider>,
    );
    expect(screen.getByText("Khách website #2559")).toBeInTheDocument();
    expect(screen.queryByText("2559b020-b33f")).not.toBeInTheDocument();
  });
});

describe("MessageBubble reply", () => {
  const sent = { ...baseMessage, externalId: "m_1" };
  const renderBubble = (
    props: Partial<React.ComponentProps<typeof MessageBubble>>,
  ) =>
    render(
      <TooltipProvider>
        <MessageBubble message={sent as A} {...props} />
      </TooltipProvider>,
    );

  it("offers Reply next to the emoji button and picks the message", () => {
    const onReply = vi.fn();
    renderBubble({ onReply });
    fireEvent.click(
      screen.getByRole("button", { name: "conversations.reply.action" }),
    );
    expect(onReply).toHaveBeenCalledWith(sent);
  });

  it("offers no Reply for a message the platform never got", () => {
    render(
      <TooltipProvider>
        <MessageBubble message={baseMessage as A} onReply={vi.fn()} />
      </TooltipProvider>,
    );
    expect(
      screen.queryByRole("button", { name: "conversations.reply.action" }),
    ).not.toBeInTheDocument();
  });

  describe("long-press on a phone", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const longPress = () => {
      fireEvent.pointerDown(screen.getByText("hello"), {
        pointerType: "touch",
        clientX: 10,
        clientY: 10,
      });
      act(() => {
        vi.advanceTimersByTime(600);
      });
    };

    it("opens the emoji bar and a menu with Reply", () => {
      const onReply = vi.fn();
      const onReact = vi.fn();
      renderBubble({ onReply, onReact, canReact: true });
      longPress();

      const menu = screen.getByRole("dialog");
      fireEvent.click(
        within(menu).getAllByRole("button", {
          name: "conversations.reactions.quickReact",
        })[0],
      );
      expect(onReact).toHaveBeenCalledWith("msg-1", "👍", "react");

      longPress();
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "conversations.reply.action",
        }),
      );
      expect(onReply).toHaveBeenCalledWith(sent);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("leaves the emoji bar out where reactions can't be sent", () => {
      renderBubble({
        onReply: vi.fn(),
        canReact: true,
        reactionWindowClosed: true,
      });
      longPress();
      expect(
        within(screen.getByRole("dialog")).queryByRole("button", {
          name: "conversations.reactions.quickReact",
        }),
      ).not.toBeInTheDocument();
    });

    it("does not open when the finger moves, so scrolling still works", () => {
      renderBubble({ onReply: vi.fn() });
      const bubble = screen.getByText("hello");
      fireEvent.pointerDown(bubble, {
        pointerType: "touch",
        clientX: 10,
        clientY: 10,
      });
      fireEvent.pointerMove(bubble, {
        pointerType: "touch",
        clientX: 10,
        clientY: 40,
      });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});

describe("MessageBubble receipt", () => {
  const sent = {
    ...baseMessage,
    direction: "OUTBOUND" as const,
    authorType: "BOT" as const,
    status: "SENT" as const,
  };
  const renderBubble = (
    message: React.ComponentProps<typeof MessageBubble>["message"],
    showReceipt = true,
  ) =>
    render(
      <TooltipProvider>
        <MessageBubble message={message} showReceipt={showReceipt} />
      </TooltipProvider>,
    );

  it.each([
    [undefined, "conversations.composer.receiptSent"],
    ["DELIVERED" as const, "conversations.composer.receiptDelivered"],
    ["READ" as const, "conversations.composer.receiptRead"],
  ])("shows %s as %s", (receipt, label) => {
    renderBubble({ ...sent, receipt });
    expect(screen.getByTestId("message-receipt")).toHaveTextContent(label);
  });

  it("shows the receipt on a staff reply imported with no status", () => {
    renderBubble({ ...sent, status: undefined, receipt: "READ" });
    expect(screen.getByTestId("message-receipt")).toHaveTextContent(
      "conversations.composer.receiptRead",
    );
  });

  it("shows nothing on a customer, pending or older message", () => {
    renderBubble(baseMessage);
    renderBubble({ ...sent, status: "PENDING" });
    renderBubble({ ...sent, receipt: "READ" }, false);
    expect(screen.queryByTestId("message-receipt")).toBeNull();
  });
});

describe("MessageBubble time", () => {
  it("shows how long ago it was sent, with the full time on hover", () => {
    const dateSent = new Date(Date.now() - 5 * 60_000).toISOString();
    render(
      <TooltipProvider>
        <MessageBubble message={{ ...baseMessage, dateSent }} />
      </TooltipProvider>,
    );
    const time = document.querySelector(`time[datetime="${dateSent}"]`);
    expect(time?.textContent).toBe("5 minutes ago");
  });
});
