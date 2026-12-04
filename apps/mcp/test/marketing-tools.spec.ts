import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@repo/client");

import * as api from "@repo/client";
import { connect, textOf } from "./mcp-client";

const KEY = "client-key:client-secret";

const READS = { readOnlyHint: true };
const ADDS = { readOnlyHint: false, destructiveHint: false };
const SWITCHES = { ...ADDS, idempotentHint: true };
const OVERWRITES = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
};
const DELETES = { readOnlyHint: false, destructiveHint: true };
// Customers or the public see the result on another platform.
const OPEN = { openWorldHint: true };

const page = { _metadata: { pagination: { total: 1 } } };

// Each tool: its arguments, the @repo/client call it makes with them, the
// API response, what the tool returns, and its annotations.
const cases: [
  tool: string,
  args: Record<string, unknown>,
  call: keyof typeof api,
  request: Record<string, unknown>,
  response: unknown,
  result: unknown,
  annotations: Record<string, boolean>,
][] = [
  [
    "get_marketing_overview",
    { range: "30d" },
    "marketingOverviewClientControllerGetV1",
    { query: { range: "30d" } },
    { data: { stages: [] } },
    { stages: [] },
    READS,
  ],
  [
    "preview_marketing_audience",
    { preset: "ASKED_PRICE" },
    "marketingAudienceClientControllerPreviewV1",
    { body: { preset: "ASKED_PRICE" } },
    { data: { reached: 12 } },
    { reached: 12 },
    READS,
  ],
  [
    "list_marketing_audience_customers",
    {
      match: "ALL",
      conditions: [
        { field: "LAST_MESSAGE", operator: "WITHIN_DAYS", number: 7 },
      ],
      page: 2,
    },
    "marketingAudienceClientControllerCustomersV1",
    {
      query: { page: 2 },
      body: {
        match: "ALL",
        conditions: [
          { field: "LAST_MESSAGE", operator: "WITHIN_DAYS", number: 7 },
        ],
      },
    },
    { data: [{ id: "c1" }], ...page },
    { customers: [{ id: "c1" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "list_marketing_audiences",
    {},
    "marketingSavedAudienceClientControllerListV1",
    { query: {} },
    { data: [{ id: "a1" }], ...page },
    { audiences: [{ id: "a1" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "list_marketing_sends",
    { mode: "AUTO", active: false },
    "marketingSendClientControllerListV1",
    { query: { mode: "AUTO", active: "false" } },
    { data: [{ id: "s1" }], ...page },
    { sends: [{ id: "s1" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "get_marketing_send",
    { sendId: "s1" },
    "marketingSendClientControllerGetV1",
    { path: { send: "s1" } },
    { data: { id: "s1" } },
    { id: "s1" },
    READS,
  ],
  [
    "list_marketing_send_replies",
    { sendId: "s1" },
    "marketingSendClientControllerRepliesV1",
    { path: { send: "s1" }, query: {} },
    { data: [{ customerId: "c1" }], ...page },
    { replies: [{ customerId: "c1" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "get_marketing_settings",
    {},
    "marketingSettingsClientControllerGetV1",
    {},
    { data: { restAfter: 3 } },
    { restAfter: 3 },
    READS,
  ],
  [
    "create_marketing_audience",
    { name: "Mua lại", preset: "REPURCHASE" },
    "marketingSavedAudienceClientControllerCreateV1",
    { body: { name: "Mua lại", preset: "REPURCHASE" } },
    { data: { id: "a1" } },
    { id: "a1" },
    ADDS,
  ],
  [
    "draft_marketing_send_text",
    { preset: "ASKED_PRICE", offer: "Giảm 10%" },
    "marketingSendClientControllerDraftV1",
    { body: { preset: "ASKED_PRICE", offer: "Giảm 10%" } },
    { data: { text: "Chào {name}" } },
    { text: "Chào {name}" },
    ADDS,
  ],
  [
    "start_marketing_send",
    {
      name: "Nhắc khách hỏi giá",
      mode: "ONCE",
      preset: "ASKED_PRICE",
      text: "Chào {name}, shop giảm 10% cho {product} nè",
    },
    "marketingSendClientControllerCreateV1",
    {
      body: {
        name: "Nhắc khách hỏi giá",
        mode: "ONCE",
        preset: "ASKED_PRICE",
        text: "Chào {name}, shop giảm 10% cho {product} nè",
      },
    },
    { data: { id: "s1" } },
    { id: "s1" },
    { ...ADDS, ...OPEN },
  ],
  [
    "update_marketing_audience",
    { audienceId: "a1", name: "Khách cũ" },
    "marketingSavedAudienceClientControllerUpdateV1",
    { path: { audience: "a1" }, body: { name: "Khách cũ" } },
    { data: { id: "a1" } },
    { id: "a1" },
    OVERWRITES,
  ],
  [
    "update_marketing_send",
    { sendId: "s1", active: false },
    "marketingSendClientControllerUpdateV1",
    { path: { send: "s1" }, body: { active: false } },
    { data: { id: "s1", active: false } },
    { id: "s1", active: false },
    OVERWRITES,
  ],
  [
    "update_marketing_settings",
    { sendFrom: "09:00", sendTo: "20:00" },
    "marketingSettingsClientControllerUpdateV1",
    { body: { sendFrom: "09:00", sendTo: "20:00" } },
    { data: { sendFrom: "09:00" } },
    { sendFrom: "09:00" },
    OVERWRITES,
  ],
  [
    "delete_marketing_audience",
    { audienceId: "a1" },
    "marketingSavedAudienceClientControllerDeleteV1",
    { path: { audience: "a1" } },
    {},
    { deleted: "a1" },
    DELETES,
  ],
  [
    "list_marketing_posts",
    { status: ["SUGGESTED", "DRAFT"] },
    "marketingPostClientControllerListV1",
    { query: { status: "SUGGESTED,DRAFT" } },
    { data: [{ id: "p1" }], ...page },
    { posts: [{ id: "p1" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "get_marketing_post",
    { postId: "p1" },
    "marketingPostClientControllerGetV1",
    { path: { post: "p1" } },
    { data: { id: "p1" } },
    { id: "p1" },
    READS,
  ],
  [
    "get_post_suggest_settings",
    {},
    "marketingPostClientControllerGetSuggestSettingsV1",
    {},
    { data: { enabled: true } },
    { enabled: true },
    READS,
  ],
  [
    "write_marketing_post_variants",
    { text: "Tết sale", platforms: ["THREADS"] },
    "marketingPostClientControllerVariantsV1",
    { body: { text: "Tết sale", platforms: ["THREADS"] } },
    { data: { THREADS: "Tết này..." } },
    { THREADS: "Tết này..." },
    ADDS,
  ],
  [
    "retry_marketing_post",
    { postId: "p1" },
    "marketingPostClientControllerRetryV1",
    { path: { post: "p1" } },
    { data: { id: "p1", status: "PUBLISHING" } },
    { id: "p1", status: "PUBLISHING" },
    { ...SWITCHES, ...OPEN },
  ],
  [
    "update_post_suggest_settings",
    {
      enabled: true,
      perWeek: 3,
      time: "20:00",
      days: [1, 3, 5],
      accountIds: ["acc-1"],
      sources: ["KNOWLEDGE"],
    },
    "marketingPostClientControllerUpdateSuggestSettingsV1",
    {
      body: {
        enabled: true,
        perWeek: 3,
        time: "20:00",
        days: [1, 3, 5],
        accountIds: ["acc-1"],
        sources: ["KNOWLEDGE"],
      },
    },
    { data: { enabled: true } },
    { enabled: true },
    OVERWRITES,
  ],
  [
    "delete_marketing_post",
    { postId: "p1" },
    "marketingPostClientControllerRemoveV1",
    { path: { post: "p1" } },
    {},
    { deleted: "p1" },
    DELETES,
  ],
  [
    "get_customer_marketing",
    { customerId: "c1" },
    "customerMarketingClientControllerGetV1",
    { path: { id: "c1" } },
    { data: { stage: "ASKED_PRICE" } },
    { stage: "ASKED_PRICE" },
    READS,
  ],
  [
    "list_customer_marketing_events",
    { customerId: "c1" },
    "customerMarketingClientControllerListEventsV1",
    { path: { id: "c1" }, query: {} },
    { data: [{ kind: "STAGE" }], ...page },
    { events: [{ kind: "STAGE" }], pagination: { total: 1 } },
    READS,
  ],
  [
    "update_customer_marketing",
    { customerId: "c1", permission: "STOPPED", reason: "Khách xin dừng" },
    "customerMarketingClientControllerUpdateV1",
    {
      path: { id: "c1" },
      body: { permission: "STOPPED", reason: "Khách xin dừng" },
    },
    { data: { permission: "STOPPED" } },
    { permission: "STOPPED" },
    OVERWRITES,
  ],
];

const post = {
  id: "p1",
  text: "Hộp quà Tết",
  imageUrls: ["https://img.example/a.jpg"],
  variants: { THREADS: "Tết này" },
  status: "SUGGESTED",
  scheduledAt: "2026-12-08T13:00:00.000Z",
  targets: [{ accountId: "acc-1" }, { accountId: "acc-2" }],
};

describe("marketing tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(cases)(
    "%s calls the API with the caller's key",
    async (tool, args, call, request, response, result) => {
      vi.mocked(api[call] as () => unknown).mockResolvedValue({
        data: response,
      });
      const client = await connect({ "x-api-key": KEY });

      const output = await client.callTool({ name: tool, arguments: args });

      expect(output.isError).toBeFalsy();
      expect(api[call]).toHaveBeenCalledWith(
        expect.objectContaining({ auth: KEY, ...request }),
      );
      expect(JSON.parse(textOf(output))).toEqual(result);
    },
  );

  it.each(cases)(
    "%s says what kind of change it makes",
    async (tool, _args, _call, _request, _response, _result, annotations) => {
      vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue(
        {} as never,
      );
      const client = await connect({ "x-api-key": KEY });

      const { tools } = await client.listTools();

      expect(tools.find((t) => t.name === tool)?.annotations).toEqual(
        annotations,
      );
    },
  );

  it.each([
    [{ text: "Tết sale", accountIds: ["acc-1"] }, "CreateV1", {}],
    [
      { postId: "p1", text: "Tết sale", accountIds: ["acc-1"] },
      "UpdateV1",
      { path: { post: "p1" } },
    ],
  ] as const)(
    "save_marketing_post_draft never publishes (%#)",
    async (args, call, request) => {
      const fn = api[`marketingPostClientController${call}`];
      vi.mocked(fn).mockResolvedValue({
        data: { data: { id: "p1" } },
      } as never);
      const client = await connect({ "x-api-key": KEY });

      const output = await client.callTool({
        name: "save_marketing_post_draft",
        arguments: args,
      });

      expect(output.isError).toBeFalsy();
      expect(fn).toHaveBeenCalledWith(
        expect.objectContaining({
          ...request,
          body: { text: "Tết sale", accountIds: ["acc-1"], draft: true },
        }),
      );
    },
  );

  it("publish_marketing_post keeps the post and publishes it at the given time", async () => {
    vi.mocked(api.marketingPostClientControllerGetV1).mockResolvedValue({
      data: { data: post },
    } as never);
    vi.mocked(api.marketingPostClientControllerUpdateV1).mockResolvedValue({
      data: { data: { ...post, status: "SCHEDULED" } },
    } as never);
    const client = await connect({ "x-api-key": KEY });

    const output = await client.callTool({
      name: "publish_marketing_post",
      arguments: { postId: "p1", publishAt: post.scheduledAt },
    });

    expect(output.isError).toBeFalsy();
    expect(api.marketingPostClientControllerUpdateV1).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: KEY,
        path: { post: "p1" },
        body: {
          text: post.text,
          imageUrls: post.imageUrls,
          variants: post.variants,
          accountIds: ["acc-1", "acc-2"],
          publishAt: post.scheduledAt,
          draft: false,
        },
      }),
    );
    expect(JSON.parse(textOf(output)).status).toBe("SCHEDULED");
  });

  it("publish_marketing_post posts now without a time, and is open-world", async () => {
    vi.mocked(api.marketingPostClientControllerGetV1).mockResolvedValue({
      data: { data: post },
    } as never);
    vi.mocked(api.marketingPostClientControllerUpdateV1).mockResolvedValue({
      data: { data: post },
    } as never);
    vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue(
      {} as never,
    );
    const client = await connect({ "x-api-key": KEY });

    await client.callTool({
      name: "publish_marketing_post",
      arguments: { postId: "p1" },
    });
    const { tools } = await client.listTools();

    expect(api.marketingPostClientControllerUpdateV1).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ publishAt: null, draft: false }),
      }),
    );
    expect(
      tools.find((t) => t.name === "publish_marketing_post")?.annotations,
    ).toEqual({ ...ADDS, ...OPEN });
  });

  it("publish_marketing_post passes on the API's error and publishes nothing", async () => {
    vi.mocked(api.marketingPostClientControllerGetV1).mockResolvedValue({
      error: { message: "Không tìm thấy bài đăng" },
    } as never);
    const client = await connect({ "x-api-key": KEY });

    const output = await client.callTool({
      name: "publish_marketing_post",
      arguments: { postId: "p404" },
    });

    expect(output.isError).toBe(true);
    expect(textOf(output)).toBe("Không tìm thấy bài đăng");
    expect(api.marketingPostClientControllerUpdateV1).not.toHaveBeenCalled();
  });

  it("hides marketing writes from a key that may only read them", async () => {
    vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue({
      data: {
        data: { permissions: [{ subject: "MARKETING", action: ["read"] }] },
      },
    } as never);
    const client = await connect({ "x-api-key": KEY });

    const names = (await client.listTools()).tools.map((t) => t.name);

    expect(names).toContain("list_marketing_sends");
    expect(names).toContain("list_marketing_posts");
    for (const write of [
      "start_marketing_send",
      "publish_marketing_post",
      "save_marketing_post_draft",
      "delete_marketing_post",
    ])
      expect(names).not.toContain(write);
  });

  it("lists no marketing tools for a key without the marketing permission", async () => {
    vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue({
      data: {
        data: { permissions: [{ subject: "CUSTOMER", action: ["read"] }] },
      },
    } as never);
    const client = await connect({ "x-api-key": KEY });

    const names = (await client.listTools()).tools.map((t) => t.name);

    // Customer marketing tools follow customer access, as in the app.
    expect(names).toContain("get_customer_marketing");
    expect(
      names.filter((n) =>
        /marketing_(overview|audience|send|post|settings)|post_suggest/.test(n),
      ),
    ).toEqual([]);
  });
});

describe("start_marketing_send steps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const send = {
    name: "Nhắc khách",
    mode: "ONCE",
    preset: "ASKED_PRICE",
    text: "Chào {name}",
    followUps: [{ text: "Tin 2" }],
  };

  it("numbers messages from 0, as the API does", async () => {
    vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue(
      {} as never,
    );
    const client = await connect({ "x-api-key": KEY });

    const { tools } = await client.listTools();
    const schema = JSON.stringify(
      tools.find((t) => t.name === "start_marketing_send")?.inputSchema,
    );

    expect(schema).toContain("SEND: 0 is text (Tin 1), 1 is followUps[0]");
  });

  it.each([
    [
      "an IF_REPLIED inside a branch",
      [
        {
          type: "IF_REPLIED",
          yes: [{ type: "IF_REPLIED" }],
          no: [{ type: "SEND", message: 1 }],
        },
      ],
    ],
    [
      "more than 20 steps counting branches",
      Array.from({ length: 10 }, () => ({
        type: "IF_REPLIED",
        yes: [{ type: "SEND", message: 0 }],
        no: [{ type: "HANDOVER" }],
      })),
    ],
  ])("refuses %s before calling the API", async (_label, steps) => {
    const client = await connect({ "x-api-key": KEY });

    const output = await client.callTool({
      name: "start_marketing_send",
      arguments: { ...send, steps },
    });

    expect(output.isError).toBe(true);
    expect(api.marketingSendClientControllerCreateV1).not.toHaveBeenCalled();
  });

  it("passes a valid journey through", async () => {
    vi.mocked(api.marketingSendClientControllerCreateV1).mockResolvedValue({
      data: { data: { id: "s1" } },
    } as never);
    const steps = [
      { type: "SEND", message: 0 },
      { type: "WAIT", hours: 24 },
      {
        type: "IF_REPLIED",
        yes: [{ type: "HANDOVER" }],
        no: [{ type: "SEND", message: 1 }],
      },
    ];
    const client = await connect({ "x-api-key": KEY });

    const output = await client.callTool({
      name: "start_marketing_send",
      arguments: { ...send, steps },
    });

    expect(output.isError).toBeFalsy();
    expect(api.marketingSendClientControllerCreateV1).toHaveBeenCalledWith(
      expect.objectContaining({ body: { ...send, steps } }),
    );
  });
});

describe("save_marketing_post_draft", () => {
  it("is listed to a key that may only edit posts", async () => {
    vi.mocked(api.clientCredentialClientControllerMeV1).mockResolvedValue({
      data: {
        data: { permissions: [{ subject: "MARKETING", action: ["update"] }] },
      },
    } as never);
    const client = await connect({ "x-api-key": KEY });

    const names = (await client.listTools()).tools.map((t) => t.name);

    expect(names).toContain("save_marketing_post_draft");
    expect(names).toContain("publish_marketing_post");
  });
});
