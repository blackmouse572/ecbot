import "@/i18n";
import { Form } from "@repo/ui/common-components";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  created: [] as unknown[],
  processed: [] as unknown[],
  linked: [] as unknown[],
  calls: [] as string[],
  createError: null as unknown,
  linkFailed: 0,
  // What the link check returns for a pasted Google link.
  linkCheck: undefined as unknown,
  checkedUrls: [] as string[],
}));
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/components/common/tiptap-editor", () => ({
  TipTapEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      data-testid="tiptap-editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, toast };
});

vi.mock("../../../../hooks/api", () => ({
  useKnowledgeTags: () => ({ tags: [], isLoading: false }),
  useCreateKnowledgeItem: () => ({
    mutateAsync: async (data: unknown) => {
      if (api.createError) throw api.createError;
      api.created.push(data);
      return { data: { data: { id: "item-1" } } };
    },
  }),
  useProcessKnowledgeItem: () => ({
    mutateAsync: async (args: unknown) => {
      api.calls.push("process");
      api.processed.push(args);
    },
  }),
  useLinkKnowledgeItemToChatbots: () => ({
    mutateAsync: async (args: unknown) => {
      api.calls.push("link");
      api.linked.push(args);
      return { failed: api.linkFailed };
    },
  }),
}));

vi.mock("../../../../hooks/api/knowledge-base", () => ({
  useKnowledgeLinkCheck: (_kb: string, url: string) => {
    if (url) api.checkedUrls.push(url);
    return {
      data: url ? api.linkCheck : undefined,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    };
  },
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: () => {} }),
    RouteFocusModal: Object.assign(Pass, {
      Form: ({ form, children }: { form: never; children: ReactNode }) => (
        <Form {...(form as object)}>{children}</Form>
      ),
      Header: Pass,
      Body: Pass,
    }),
  };
});

import { KnowledgeItemCreateForm } from "./knowledge-item-create-form";

describe("KnowledgeItemCreateForm", () => {
  beforeEach(() => {
    api.created = [];
    api.processed = [];
    api.linked = [];
    api.calls = [];
    api.createError = null;
    api.linkFailed = 0;
    api.linkCheck = undefined;
    api.checkedUrls = [];
    toast.error.mockReset();
    toast.info.mockReset();
  });

  // #168: the API now says why a file is refused (empty, not really a PDF);
  // a generic "Failed to create" hid it.
  it("shows the API's reason when the item is refused", async () => {
    api.createError = Object.assign(new Error("Request failed"), {
      response: {
        status: 422,
        data: { statusCode: 5026, message: "The file is empty." },
      },
    });
    const { container } = render(
      <NuqsTestingAdapter searchParams="?t=TEXT">
        <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
      </NuqsTestingAdapter>,
    );

    fireEvent.change(container.querySelector('input[name="title"]')!, {
      target: { value: "Return policy" },
    });
    fireEvent.change(
      container.querySelector('[data-testid="tiptap-editor"]')!,
      {
        target: { value: "Returns are accepted within 7 days." },
      },
    );
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("The file is empty."),
    );
  });

  it("starts processing a new TEXT item right away instead of leaving it a draft", async () => {
    const { container } = render(
      <NuqsTestingAdapter searchParams="?t=TEXT">
        <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
      </NuqsTestingAdapter>,
    );

    fireEvent.change(container.querySelector('input[name="title"]')!, {
      target: { value: "Return policy" },
    });
    fireEvent.change(
      container.querySelector('[data-testid="tiptap-editor"]')!,
      {
        target: { value: "Returns are accepted within 7 days." },
      },
    );
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(api.created).toHaveLength(1));
    await waitFor(() =>
      expect(api.processed).toEqual([
        { knowledgeBaseId: "kb-1", id: "item-1" },
      ]),
    );
    expect(screen.queryByText(/error/i)).not.toBeInTheDocument();
  });

  const fillTextItem = (container: HTMLElement) => {
    fireEvent.change(container.querySelector('input[name="title"]')!, {
      target: { value: "Return policy" },
    });
    fireEvent.change(
      container.querySelector('[data-testid="tiptap-editor"]')!,
      {
        target: { value: "Returns are accepted within 7 days." },
      },
    );
  };

  const renderTextForm = (agentId?: string) =>
    render(
      <NuqsTestingAdapter searchParams="?t=TEXT">
        <KnowledgeItemCreateForm
          workspaceSlug="ws"
          knowledgeBaseId="kb-1"
          agentId={agentId}
        />
      </NuqsTestingAdapter>,
    );

  // #283: the form has no agent picker; opened from an agent's page, the
  // new item is linked to that agent.
  it("has no agent picker", () => {
    renderTextForm("bot-1");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("links the new item to the agent it was opened from before processing it", async () => {
    const { container } = renderTextForm("bot-1");
    fillTextItem(container);
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(api.processed).toHaveLength(1));
    expect(api.linked).toEqual([
      { knowledgeItemId: "item-1", chatbotIds: ["bot-1"] },
    ]);
    // Ingestion stamps the linked agents on the vectors, so link first.
    expect(api.calls).toEqual(["link", "process"]);
  });

  it("does not call the link endpoint when opened outside an agent", async () => {
    const { container } = renderTextForm();
    fillTextItem(container);
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(api.processed).toHaveLength(1));
    expect(api.linked).toEqual([]);
  });

  it("tells the user when the agent could not be linked", async () => {
    api.linkFailed = 1;
    const { container } = renderTextForm("bot-1");
    fillTextItem(container);
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(api.processed).toHaveLength(1));
    expect(toast.info).toHaveBeenCalledWith(
      "Item created, but 1 agent could not be linked. Link it from the agent's Knowledge Base section.",
    );
  });

  const renderFileForm = () =>
    render(
      <NuqsTestingAdapter searchParams="?t=FILE">
        <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
      </NuqsTestingAdapter>,
    );

  // #167: a new FILE item must start processing like URL and TEXT do,
  // not wait in Draft for the "Process" action.
  it("starts processing a new FILE item right away, once", async () => {
    const { container } = renderFileForm();
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: {
        files: [
          new File(["q"], "kunmart-faq.pdf", { type: "application/pdf" }),
        ],
      },
    });
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() =>
      expect(api.processed).toEqual([
        { knowledgeBaseId: "kb-1", id: "item-1" },
      ]),
    );
    expect(api.created).toEqual([
      expect.objectContaining({
        type: "FILE",
        title: "kunmart-faq",
        sendable: false,
      }),
    ]);
  });

  // One Tệp card for documents and images, with one switch for sending.
  describe("send to customers", () => {
    const pick = (container: HTMLElement, files: File[]) =>
      fireEvent.change(container.querySelector('input[type="file"]')!, {
        target: { files },
      });
    const pdf = new File(["q"], "thuc-don.pdf", { type: "application/pdf" });
    const png = new File(["x"], "ao-thun.png", { type: "image/png" });
    const toggle = () =>
      screen.findByRole("switch", { name: "Send to customers" });

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => "blob:preview");
    });

    it("starts on for photos and off for documents", async () => {
      const photos = renderFileForm();
      pick(photos.container, [png]);
      expect(await toggle()).toBeChecked();
      photos.unmount();

      const documents = renderFileForm();
      pick(documents.container, [png, pdf]);
      expect(await toggle()).not.toBeChecked();
    });

    it("sends the owner's choice with every file", async () => {
      const { container } = renderFileForm();
      pick(container, [pdf, png]);
      fireEvent.click(await toggle());
      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() => expect(api.processed).toHaveLength(2));
      expect(api.created).toEqual([
        expect.objectContaining({
          type: "FILE",
          title: "thuc-don",
          sendable: true,
        }),
        expect.objectContaining({
          type: "MEDIA",
          title: "ao-thun",
          sendable: true,
        }),
      ]);
    });

    it("keeps the owner's choice when more files are picked", async () => {
      const { container } = renderFileForm();
      pick(container, [png]);
      fireEvent.click(await toggle());
      pick(container, [png]);

      expect(await toggle()).not.toBeChecked();
    });
  });

  it("gives the tag picker a placeholder", () => {
    renderFileForm();
    expect(
      screen.getByPlaceholderText("Enter tag name..."),
    ).toBeInTheDocument();
  });

  // Many files at once, each becoming its own item named after its file,
  // linked and processed like any other item.
  describe("many files", () => {
    const pick = (container: HTMLElement, files: File[]) =>
      fireEvent.change(container.querySelector('input[type="file"]')!, {
        target: { files },
      });
    const image = (name: string) =>
      new File(["x"], name, { type: "image/png" });

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => "blob:preview");
    });

    it("creates one MEDIA item per file, named after the file", async () => {
      const { container } = render(
        <NuqsTestingAdapter searchParams="?t=FILE">
          <KnowledgeItemCreateForm
            workspaceSlug="ws"
            knowledgeBaseId="kb-1"
            agentId="bot-1"
          />
        </NuqsTestingAdapter>,
      );
      expect(container.querySelector('input[name="title"]')).toBeNull();

      pick(container, [image("banner-1.png"), image("menu do uong.png")]);
      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() => expect(api.processed).toHaveLength(2));
      expect(api.created).toEqual([
        expect.objectContaining({ type: "MEDIA", title: "banner-1" }),
        expect.objectContaining({ type: "MEDIA", title: "menu do uong" }),
      ]);
      expect(api.linked).toHaveLength(2);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("lists each picked file with its type icon and size", () => {
      const { container } = render(
        <NuqsTestingAdapter searchParams="?t=FILE">
          <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
        </NuqsTestingAdapter>,
      );
      pick(container, [
        new File(["%PNG"], "banner.png", { type: "image/png" }),
      ]);

      expect(screen.getByText("banner.png")).toBeInTheDocument();
      expect(screen.getByText("4 bytes")).toBeInTheDocument();
      expect(screen.getByText("1 file, 4 bytes")).toBeInTheDocument();
      expect(
        container.querySelector('[data-slot="file-type"][data-type="png"]'),
      ).not.toBeNull();
    });

    it("says images are read by vision AI and what it costs", () => {
      render(
        <NuqsTestingAdapter searchParams="?t=FILE">
          <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
        </NuqsTestingAdapter>,
      );
      expect(
        screen.getByText(/vision AI.*2,000 tokens each\.$/),
      ).toBeInTheDocument();
    });

    it("refuses a file that is neither a document nor an image", async () => {
      const { container } = render(
        <NuqsTestingAdapter searchParams="?t=FILE">
          <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
        </NuqsTestingAdapter>,
      );
      const accept = container
        .querySelector('input[type="file"]')!
        .getAttribute("accept");
      expect(accept).toContain("pdf");
      expect(accept).toContain("image/png");

      pick(container, [
        new File(["x"], "data.zip", { type: "application/zip" }),
      ]);
      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() =>
        expect(screen.getByText(/PDF, DOCX, TXT/)).toBeInTheDocument(),
      );
      expect(api.created).toHaveLength(0);
    });

    it("marks the failed file and retries just that one", async () => {
      let calls = 0;
      api.createError = null;
      const { container } = render(
        <NuqsTestingAdapter searchParams="?t=FILE">
          <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
        </NuqsTestingAdapter>,
      );
      pick(container, [image("a.png"), image("b.png"), image("c.png")]);
      const realPush = api.created.push.bind(api.created);
      api.created.push = (...items: unknown[]) => {
        calls += 1;
        if (calls === 2) throw new Error("boom");
        return realPush(...items);
      };
      fireEvent.submit(container.querySelector("form")!);

      expect(
        await screen.findByText("2 of 3 uploaded, 1 failed"),
      ).toBeInTheDocument();
      expect(screen.getAllByText(/Uploaded/)).toHaveLength(2);
      expect(screen.getByText(/Failed at/)).toBeInTheDocument();
      expect(api.processed).toHaveLength(2);

      fireEvent.click(screen.getByRole("button", { name: "Retry upload" }));
      expect(await screen.findByText("3 of 3 uploaded")).toBeInTheDocument();
      expect(api.created).toHaveLength(3);
      expect(api.processed).toHaveLength(3);
    });
  });

  describe("Google links", () => {
    const SHEET = "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjK/edit";
    const renderUrlForm = () =>
      render(
        <NuqsTestingAdapter searchParams="?t=URL">
          <KnowledgeItemCreateForm workspaceSlug="ws" knowledgeBaseId="kb-1" />
        </NuqsTestingAdapter>,
      );
    const paste = (container: HTMLElement, url: string) =>
      fireEvent.change(container.querySelector('input[name="content"]')!, {
        target: { value: url },
      });

    it("shows what a pasted sheet holds, names the item after it and skips pages", async () => {
      api.linkCheck = {
        found: true,
        provider: "google_sheets",
        title: "Bảng giá tháng 12",
        parts: [
          { name: "Áo", rows: 120 },
          { name: "Quần", rows: 94 },
        ],
        rows: 214,
      };
      const { container } = renderUrlForm();
      expect(
        container.querySelector('input[name="metadata.maxPages"]'),
      ).toBeInTheDocument();

      paste(container, SHEET);

      // Read first, then the file once the check answers.
      expect(screen.getByTestId("link-source-card")).toHaveTextContent(
        "Reading the file",
      );
      await waitFor(
        () =>
          expect(screen.getByTestId("link-source-card")).toHaveTextContent(
            "Bảng giá tháng 12",
          ),
        { timeout: 2000 },
      );
      expect(screen.getByText("Áo · 120")).toBeInTheDocument();
      expect(api.checkedUrls).toContain(SHEET);
      await waitFor(() =>
        expect(
          (container.querySelector('input[name="title"]') as HTMLInputElement)
            .value,
        ).toBe("Bảng giá tháng 12"),
      );
      expect(
        container.querySelector('input[name="metadata.maxPages"]'),
      ).not.toBeInTheDocument();

      fireEvent.submit(container.querySelector("form")!);
      await waitFor(() => expect(api.created).toHaveLength(1));
      expect(api.created[0]).toMatchObject({
        type: "URL",
        title: "Bảng giá tháng 12",
        content: SHEET,
      });
    });

    it("says a private file must be shared and keeps Tạo off", async () => {
      api.linkCheck = {
        found: true,
        provider: "google_sheets",
        error: "not_shared",
      };
      const { container } = renderUrlForm();
      fireEvent.change(container.querySelector('input[name="title"]')!, {
        target: { value: "Bảng giá" },
      });

      paste(container, SHEET);

      expect(
        await screen.findByTestId(
          "link-source-alert-error",
          {},
          { timeout: 2000 },
        ),
      ).toHaveTextContent("This file isn't shared");
      expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    });

    it("asks for Publish on an unpublished Notion page", async () => {
      api.linkCheck = { found: true, provider: "notion", error: "not_shared" };
      const { container } = renderUrlForm();

      paste(
        container,
        "https://lumi.notion.site/Menu-11111111111141118111111111111111",
      );

      expect(
        await screen.findByTestId(
          "link-source-alert-error",
          {},
          { timeout: 2000 },
        ),
      ).toHaveTextContent("Turn on Publish for this page.");
    });

    it("asks for link sharing on an Airtable view that isn't shared", async () => {
      api.linkCheck = {
        found: true,
        provider: "airtable",
        error: "not_shared",
      };
      const { container } = renderUrlForm();

      paste(
        container,
        "https://airtable.com/appLumiShop000001/shrLumiMenu000001",
      );

      expect(
        await screen.findByTestId(
          "link-source-alert-error",
          {},
          { timeout: 2000 },
        ),
      ).toHaveTextContent("Turn on link sharing for this view.");
    });

    it("names the item after the latest file until the owner types a title", async () => {
      api.linkCheck = {
        found: true,
        provider: "google_sheets",
        title: "Bảng A",
      };
      const { container } = renderUrlForm();
      const title = () =>
        (container.querySelector('input[name="title"]') as HTMLInputElement)
          .value;

      paste(container, SHEET);
      await waitFor(() => expect(title()).toBe("Bảng A"), { timeout: 2000 });

      api.linkCheck = {
        found: true,
        provider: "google_sheets",
        title: "Bảng B",
      };
      paste(container, SHEET.replace("1AbCdEfGhIjK", "1ZyXwVuTsRqP"));
      await waitFor(() => expect(title()).toBe("Bảng B"), { timeout: 2000 });

      // Back to a web page: the file's name goes with it.
      paste(container, "https://shop.example.com/menu");
      await waitFor(() => expect(title()).toBe(""), { timeout: 2000 });

      // A title the owner typed stays.
      fireEvent.change(container.querySelector('input[name="title"]')!, {
        target: { value: "Giá sỉ" },
      });
      paste(container, SHEET);
      await new Promise((resolve) => setTimeout(resolve, 600));
      expect(title()).toBe("Giá sỉ");
    });

    it("leaves an ordinary web page to the website reader", () => {
      const { container } = renderUrlForm();
      paste(container, "https://shop.example.com/menu");

      expect(screen.queryByTestId("link-source-card")).not.toBeInTheDocument();
      expect(api.checkedUrls).toEqual([]);
    });
  });
});
