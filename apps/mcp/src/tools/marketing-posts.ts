import type { McpServer } from "@modelcontextprotocol/server";
import {
  marketingPostClientControllerCreateV1,
  marketingPostClientControllerGetSuggestSettingsV1,
  marketingPostClientControllerGetV1,
  marketingPostClientControllerListV1,
  marketingPostClientControllerRemoveV1,
  marketingPostClientControllerRetryV1,
  marketingPostClientControllerUpdateSuggestSettingsV1,
  marketingPostClientControllerUpdateV1,
  marketingPostClientControllerVariantsV1,
} from "@repo/client";
import * as z from "zod";
import {
  ADDS,
  type Allows,
  type ApiOptions,
  DELETES,
  OVERWRITES,
  READS,
  SWITCHES,
  apiError,
  paging,
  respond,
} from "./shared";

// Tiếp thị > Bài đăng: posts to the shop's Facebook Pages, Instagram, Threads
// and Telegram channels. In the API, saving a post without `draft` publishes
// it; here saving always keeps a draft, and only publish_marketing_post puts
// a post out, so an agent can't publish by accident while editing.

const PLATFORMS = ["FACEBOOK", "INSTAGRAM", "THREADS", "TELEGRAM"] as const;

const postFields = {
  text: z.string().min(1).max(5000).describe("The post, plain text."),
  imageUrls: z
    .array(z.string().regex(/^https:\/\//, "An https link."))
    .max(10)
    .optional()
    .describe(
      "https links to pictures already online. Instagram needs at least one, in JPEG.",
    ),
  variants: z
    .partialRecord(z.enum(PLATFORMS), z.string().min(1))
    .optional()
    .describe(
      "A version per channel (write_marketing_post_variants). A channel left out gets text.",
    ),
  accountIds: z
    .array(z.string())
    .min(1)
    .max(30)
    .describe(
      "The channel accounts to post to (list_accounts): Facebook Pages, Instagram, Threads, Telegram bots.",
    ),
};

export function registerMarketingPostTools(
  server: McpServer,
  api: ApiOptions,
  allows: Allows,
) {
  if (allows("MARKETING", "read")) registerReadTools(server, api);
  if (allows("MARKETING", "create")) registerCreateTools(server, api);
  // Saving a new draft needs create, editing one needs update: list it for
  // either, and the API refuses the path the key can't take.
  if (allows("MARKETING", "create") || allows("MARKETING", "update"))
    registerDraftTool(server, api);
  if (allows("MARKETING", "update")) registerUpdateTools(server, api);
  if (allows("MARKETING", "delete")) registerDeleteTools(server, api);
}

function registerReadTools(server: McpServer, api: ApiOptions) {
  server.registerTool(
    "list_marketing_posts",
    {
      title: "List marketing posts",
      description:
        "Tiếp thị > Bài đăng: posts newest first, with each account's result. SUGGESTED posts are the bot's weekly suggestions (Gợi ý): nothing goes out until approved with publish_marketing_post.",
      inputSchema: z.object({
        status: z
          .array(
            z.enum([
              "SUGGESTED",
              "DRAFT",
              "SCHEDULED",
              "PUBLISHING",
              "PUBLISHED",
              "FAILED",
            ]),
          )
          .optional(),
        search: z.string().optional(),
        ...paging,
      }),
      annotations: READS,
    },
    ({ status, ...query }) =>
      respond(
        marketingPostClientControllerListV1({
          ...api,
          query: { ...query, ...(status ? { status: status.join(",") } : {}) },
        }),
        (d) => ({ posts: d.data, pagination: d._metadata.pagination }),
      ),
  );

  server.registerTool(
    "get_marketing_post",
    {
      title: "Get marketing post",
      description:
        "One post: text, pictures, channel versions, when it goes out, and each account's result (link, or why it failed and how to fix it).",
      inputSchema: z.object({ postId: z.string() }),
      annotations: READS,
    },
    ({ postId }) =>
      respond(
        marketingPostClientControllerGetV1({ ...api, path: { post: postId } }),
        (d) => d.data,
      ),
  );

  server.registerTool(
    "get_post_suggest_settings",
    {
      title: "Get post suggestion settings",
      description:
        "Cài đặt gợi ý: whether the bot suggests posts each week, how many, on which days and time, to which accounts, and what it draws ideas from.",
      inputSchema: z.object({}),
      annotations: READS,
    },
    () =>
      respond(
        marketingPostClientControllerGetSuggestSettingsV1({ ...api }),
        (d) => d.data,
      ),
  );
}

function registerCreateTools(server: McpServer, api: ApiOptions) {
  server.registerTool(
    "write_marketing_post_variants",
    {
      title: "Write post versions per channel",
      description:
        "AI rewrites a post once per channel, in each channel's style. Saves nothing; uses AI tokens. Pass `previous` with `rewrite` to change one version.",
      inputSchema: z.object({
        text: z.string().min(1),
        platforms: z.array(z.enum(PLATFORMS)).min(1),
        previous: z.string().optional(),
        rewrite: z.enum(["DIFFERENT", "LONGER", "SHORTER"]).optional(),
        tone: z.enum(["FRIENDLY", "POLITE", "PLAYFUL"]).optional(),
        language: z.enum(["vi", "en"]).optional(),
      }),
      annotations: ADDS,
    },
    (body) =>
      respond(
        marketingPostClientControllerVariantsV1({ ...api, body }),
        (d) => d.data,
      ),
  );
}

function registerDraftTool(server: McpServer, api: ApiOptions) {
  server.registerTool(
    "save_marketing_post_draft",
    {
      title: "Save a marketing post as a draft",
      description:
        "Create a post, or edit one by postId, and keep it as a draft: nothing is published. Editing a scheduled post or a suggestion turns it back into a draft; publish it again with publish_marketing_post. Only posts not yet out can be edited.",
      inputSchema: z.object({
        postId: z.string().optional().describe("Left out: a new post."),
        ...postFields,
      }),
      annotations: OVERWRITES,
    },
    ({ postId, ...fields }) => {
      const body = { ...fields, draft: true };
      return respond(
        postId
          ? marketingPostClientControllerUpdateV1({
              ...api,
              path: { post: postId },
              body,
            })
          : marketingPostClientControllerCreateV1({ ...api, body }),
        (d) => d.data,
      );
    },
  );
}

function registerUpdateTools(server: McpServer, api: ApiOptions) {
  server.registerTool(
    "publish_marketing_post",
    {
      title: "Publish a marketing post",
      description:
        "Publish a draft or a suggestion (Gợi ý) to its accounts, now or at publishAt. The public sees it on Facebook, Instagram, Threads or Telegram, and a published post can't be taken back from here: confirm the text, pictures, accounts and time with the user first. To keep a suggestion's proposed time, pass its scheduledAt as publishAt.",
      inputSchema: z.object({
        postId: z.string(),
        publishAt: z
          .string()
          .datetime({ offset: true })
          .optional()
          .describe("ISO time to schedule it. Left out: publish now."),
      }),
      // Additive, but the public sees it on another platform.
      annotations: { ...ADDS, openWorldHint: true },
    },
    async ({ postId, publishAt }) => {
      const path = { post: postId };
      const { data, error } = await marketingPostClientControllerGetV1({
        ...api,
        path,
      });
      const post = data?.data;
      if (error || !post) return apiError(error);
      return respond(
        marketingPostClientControllerUpdateV1({
          ...api,
          path,
          body: {
            text: post.text,
            imageUrls: post.imageUrls,
            variants: post.variants,
            accountIds: post.targets.map((t) => t.accountId),
            publishAt: publishAt ?? null,
            draft: false,
          },
        }),
        (d) => d.data,
      );
    },
  );

  server.registerTool(
    "retry_marketing_post",
    {
      title: "Retry a failed marketing post",
      description:
        "Post again to the accounts that failed (Thử lại). Fix the cause first: each failed account's errorCode says what to do.",
      inputSchema: z.object({ postId: z.string() }),
      // Flips failed accounts back to pending, and the public sees the post.
      annotations: { ...SWITCHES, openWorldHint: true },
    },
    ({ postId }) =>
      respond(
        marketingPostClientControllerRetryV1({
          ...api,
          path: { post: postId },
        }),
        (d) => d.data,
      ),
  );

  server.registerTool(
    "update_post_suggest_settings",
    {
      title: "Update post suggestion settings",
      description:
        "Save Cài đặt gợi ý. Turning it on writes this week's suggestions right away, then every Monday morning. Suggestions are never published until approved.",
      inputSchema: z.object({
        enabled: z.boolean(),
        perWeek: z.number().int().min(1),
        time: z.string().describe('Posting time, shop time, "HH:mm".'),
        days: z
          .array(z.number().int().min(1).max(7))
          .min(1)
          .describe("1 Monday to 7 Sunday."),
        accountIds: z.array(z.string()),
        sources: z
          .array(z.enum(["KNOWLEDGE", "OFFERS", "QUESTIONS", "HOLIDAYS"]))
          .describe("What the bot draws ideas from."),
        avoid: z
          .string()
          .nullable()
          .optional()
          .describe("What the bot must not mention."),
      }),
      annotations: OVERWRITES,
    },
    (body) =>
      respond(
        marketingPostClientControllerUpdateSuggestSettingsV1({ ...api, body }),
        (d) => d.data,
      ),
  );
}

function registerDeleteTools(server: McpServer, api: ApiOptions) {
  server.registerTool(
    "delete_marketing_post",
    {
      title: "Delete a marketing post",
      description:
        "Delete a post here, or skip a suggestion. A post already published stays on its channels.",
      inputSchema: z.object({ postId: z.string() }),
      annotations: DELETES,
    },
    ({ postId }) =>
      respond(
        marketingPostClientControllerRemoveV1({
          ...api,
          path: { post: postId },
        }),
        () => ({ deleted: postId }),
      ),
  );
}
