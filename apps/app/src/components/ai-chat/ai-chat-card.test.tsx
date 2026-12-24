import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AIChatCard } from "./ai-chat-card";
import { AIChatProvider } from "./ai-chat-provider";
import type { ChatTransportConfig } from "./use-ai-chat-stream";

const chat = vi.hoisted(() => ({
  messages: [] as unknown[],
  status: "ready" as string,
  sendMessage: vi.fn(),
  // Chat sessions started (one per mounted provider).
  sessions: 0,
}));

const { useState: useStateForMock } = await vi.hoisted(async () => ({
  useState: (await import("react")).useState,
}));

vi.mock("./use-ai-chat-stream", async () => ({
  ...(await vi.importActual<typeof import("./use-ai-chat-stream")>(
    "./use-ai-chat-stream",
  )),
  useAiChat: () => ({
    _session: useStateForMock(() => (chat.sessions += 1))[0],
    messages: chat.messages,
    status: chat.status,
    error: undefined,
    sendMessage: chat.sendMessage,
    stop: vi.fn(),
    setMessages: vi.fn(),
  }),
}));

const transport: ChatTransportConfig = {
  path: "/api/v1/chatbots/bot-1/stream",
  includeCredentials: true,
  invalidateToolInvocations: false,
};

describe("AIChatCard session", () => {
  // Review on #916: folding Chat thử, or closing it on a phone, unmounts
  // the card. A provider above it keeps the conversation.
  it("uses the chat of a provider above it, so the conversation outlives the card", () => {
    chat.sessions = 0;
    const page = (shown: boolean) => (
      <AIChatProvider chatbotId="bot-1" transport={transport}>
        {shown && <AIChatCard chatbotId="bot-1" transport={transport} />}
      </AIChatProvider>
    );
    const { rerender } = render(page(true));
    rerender(page(false));
    rerender(page(true));

    expect(chat.sessions).toBe(1);
  });
});

describe("AIChatCard heading", () => {
  it("truncates a long heading and keeps the full text available as a title, without letting the row squeeze the actions", () => {
    const heading = `Talk with ${"A".repeat(80)}`;
    render(
      <AIChatCard chatbotId="bot-1" transport={transport} heading={heading} />,
    );
    const headingEl = screen.getByText(heading);
    expect(headingEl).toHaveClass("truncate");
    expect(headingEl).toHaveAttribute("title", heading);
  });
});

describe("AIChatCard turn", () => {
  it("keeps the reply's loader under the tool trace while the agent calls tools", () => {
    chat.status = "streaming";
    chat.messages = [
      {
        id: "u1",
        role: "user",
        parts: [{ type: "text", text: "Where is my order?" }],
      },
      {
        id: "a1",
        role: "assistant",
        parts: [
          {
            type: "tool-get_order",
            toolCallId: "r1",
            state: "input-available",
            input: { id: 7 },
          },
          {
            type: "data-tool-meta",
            id: "r1",
            data: { kind: "mcp", label: "Shopify" },
          },
        ],
      },
    ];
    render(
      <TooltipProvider>
        <AIChatCard chatbotId="bot-1" transport={transport} />
      </TooltipProvider>,
    );
    expect(
      screen.getByRole("button", { name: /Calling get_order/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Generating response...")).toBeInTheDocument();
    chat.status = "ready";
    chat.messages = [];
  });
});

describe("AIChatCard reply split by a tool call (#91)", () => {
  it("shows the text before and after a tool call as two messages", () => {
    chat.status = "ready";
    chat.messages = [
      {
        id: "a1",
        role: "assistant",
        parts: [
          { type: "text", text: "Chào bạn!" },
          {
            type: "tool-load_skill",
            toolCallId: "r1",
            state: "output-available",
            input: {},
            output: {},
          },
          { type: "text", text: "Còn hàng ạ." },
        ],
      },
    ];
    render(
      <TooltipProvider>
        <AIChatCard chatbotId="bot-1" transport={transport} />
      </TooltipProvider>,
    );
    const first = screen.getByText("Chào bạn!");
    const second = screen.getByText("Còn hàng ạ.");
    expect(first.closest(".chat-bubble")).not.toBe(
      second.closest(".chat-bubble"),
    );
    chat.messages = [];
  });
});

describe("AIChatCard for a customer", () => {
  it("shows the customer the reply only, never how the agent got there", () => {
    chat.status = "ready";
    chat.messages = [
      {
        id: "u1",
        role: "user",
        parts: [{ type: "text", text: "Còn hàng không?" }],
      },
      {
        id: "a1",
        role: "assistant",
        parts: [
          { type: "data-knowledge", data: { count: 2 } },
          { type: "reasoning", text: "checking stock" },
          {
            type: "tool-get_stock",
            toolCallId: "r1",
            state: "output-available",
            input: {},
            output: { internal_note: "VIP" },
          },
          { type: "data-tool-meta", id: "r1", data: { kind: "mcp" } },
          { type: "text", text: "Còn hàng ạ" },
          {
            type: "source-url",
            sourceId: "KB-1",
            url: "https://shop/faq",
            title: "faq",
          },
        ],
      },
    ];
    render(
      <TooltipProvider>
        <AIChatCard
          chatbotId="bot-1"
          transport={transport}
          audience="customer"
        />
      </TooltipProvider>,
    );
    expect(screen.getByText("Còn hàng ạ")).toBeInTheDocument();
    expect(screen.queryByText(/get_stock/)).not.toBeInTheDocument();
    expect(screen.queryByText(/checking stock/)).not.toBeInTheDocument();
    // A public web page the answer used is still linked (#204).
    expect(screen.getByText("KB-1 · faq")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { expanded: true }),
    ).not.toBeInTheDocument();
    chat.messages = [];
  });
});

// #257: a staff reply in the widget looked exactly like the agent's.
describe("AIChatCard staff reply", () => {
  it("draws a staff reply in its own bubble, labelled as staff", () => {
    chat.status = "ready";
    chat.messages = [
      {
        id: "b1",
        role: "assistant",
        parts: [{ type: "text", text: "Agent here" }],
      },
      {
        id: "o1",
        role: "assistant",
        metadata: { authorType: "OPERATOR" },
        parts: [{ type: "text", text: "Staff here" }],
      },
    ];
    render(
      <TooltipProvider>
        <AIChatCard
          chatbotId="bot-1"
          transport={transport}
          audience="customer"
        />
      </TooltipProvider>,
    );
    const bubble = (text: string) =>
      screen.getByText(text).closest(".chat-bubble");
    expect(bubble("Staff here")).toHaveClass("chat-bubble--operator");
    expect(bubble("Agent here")).toHaveClass("chat-bubble--bot");
    expect(screen.getAllByText("Staff")).toHaveLength(1);
    chat.messages = [];
  });
});

// #257: the greeting was small grey text in the header.
describe("AIChatCard greeting", () => {
  it("shows the greeting as the agent's first message", () => {
    chat.status = "ready";
    chat.messages = [
      {
        id: "u1",
        role: "user",
        parts: [{ type: "text", text: "Hi" }],
      },
    ];
    render(
      <TooltipProvider>
        <AIChatCard
          chatbotId="bot-1"
          transport={transport}
          heading="Shop Helper"
          greeting="Xin chào! Mình có thể giúp gì cho bạn?"
        />
      </TooltipProvider>,
    );
    const greeting = screen
      .getByText("Xin chào! Mình có thể giúp gì cho bạn?")
      .closest(".chat-bubble");
    expect(greeting).toHaveClass("chat-bubble--bot");
    expect(greeting!.compareDocumentPosition(screen.getByText("Hi"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    chat.messages = [];
  });
});

describe("AIChatCard suggested replies", () => {
  const card = (
    <TooltipProvider>
      <AIChatCard
        chatbotId="bot-1"
        transport={transport}
        greeting="Xin chào!"
        suggestedReplies={["Mình muốn đặt lịch", "Cho mình xem bảng giá"]}
        renderInput={<textarea aria-label="Message" />}
      />
    </TooltipProvider>
  );

  it("offers the replies just above the input and sends the one tapped", () => {
    chat.messages = [];
    chat.sendMessage.mockClear();
    render(card);

    expect(
      screen
        .getByRole("button", { name: "Mình muốn đặt lịch" })
        .compareDocumentPosition(
          screen.getByRole("textbox", { name: "Message" }),
        ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    fireEvent.click(screen.getByRole("button", { name: "Mình muốn đặt lịch" }));
    expect(chat.sendMessage).toHaveBeenCalledWith({
      text: "Mình muốn đặt lịch",
    });
  });

  it("hides them once the conversation has started", () => {
    chat.messages = [
      { id: "u1", role: "user", parts: [{ type: "text", text: "Hi" }] },
    ];
    render(card);

    expect(
      screen.queryByRole("button", { name: "Mình muốn đặt lịch" }),
    ).not.toBeInTheDocument();
    chat.messages = [];
  });
});

// #204: operators see every source that fed the answer, by name; customers
// (the widget) never see uploaded files or text items.
describe("AIChatCard sources", () => {
  const answer = {
    id: "m1",
    role: "assistant",
    parts: [{ type: "text", text: "Đổi trả trong 7 ngày." }],
    metadata: {
      sources: [
        {
          id: "KB-1",
          title: "Chính sách đổi trả",
          filename: "1790661848627-doi-tra.docx",
          source_url: null,
        },
      ],
    },
  };

  it("lists every source by title in Test chat", () => {
    chat.messages = [answer];
    render(
      <AIChatCard
        chatbotId="bot-1"
        transport={transport}
        showKnowledgeSources
      />,
    );

    expect(screen.getByText("KB-1 · Chính sách đổi trả")).toBeInTheDocument();
    expect(screen.queryByText(/1790661848627/)).not.toBeInTheDocument();
  });

  it("shows no uploaded-file source to customers", () => {
    chat.messages = [answer];
    render(<AIChatCard chatbotId="bot-1" transport={transport} />);

    expect(screen.queryByText(/Chính sách đổi trả/)).not.toBeInTheDocument();
  });
});
