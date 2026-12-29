// App screenshots used in the docs. `pnpm --filter docs shots` captures each
// one in English and Vietnamese against a running app with demo data (see
// README.md, "Screenshots").
//
// Each shot opens `path` (":ws" and ":agent" come from SHOTS_WORKSPACE and
// SHOTS_AGENT), runs `setup`, and records where each mark's element is. Marks
// hold positions only; their numbered labels live in the MDX next to the text
// that explains them:
//
//   <Screenshot name="knowledge-base" alt="…">
//     <Mark id="create">Add a file, a web page or a note.</Mark>
//   </Screenshot>
//
// Targets are Playwright selectors. The same selector runs in both languages,
// so match text with an alternation such as /^(Create|Tạo mới)$/. `up: n`
// widens the box to the n-th parent, `to` stretches it over a second element,
// `pad` adds space around it.

/** @typedef {{ id: string, target: string, up?: number, pad?: number, nth?: number, to?: string }} Mark */
/** @typedef {{ name: string, path: string, marks: Mark[], setup?: (page: import('playwright').Page) => Promise<void> }} Shot */

// Moves to a sub-page in the app without reloading, so the routes a setup
// mocked and the capture styles stay in place.
async function navigate(page, suffix) {
  await page.evaluate(
    (url) => {
      history.pushState({}, "", url);
      dispatchEvent(new PopStateEvent("popstate"));
    },
    new URL(page.url()).pathname + suffix,
  );
}

// Scrolls the heading that matches to the top of the view.
async function scrollToStart(page, name) {
  await page
    .getByRole("heading", { name })
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(500);
}

/** @type {Shot[]} */
export const shots = [
  {
    name: "builder-start",
    path: "/:ws/chatbot/create",
    marks: [
      { id: "describe", target: "textarea:visible", pad: 4 },
      {
        id: "templates",
        target: "role=button[name=/Restaurant|Nhà hàng/]",
        to: "role=button[name=/Scheduling|lịch hẹn|Lịch hẹn/]",
        pad: 6,
      },
    ],
  },
  {
    name: "builder-question",
    path: "/:ws/chatbot/create",
    setup: async (page) => {
      const vi = (await page.getByText("Tạo agent").count()) > 0;
      await page
        .locator("textarea:visible")
        .first()
        .fill(
          vi
            ? "Mộc Skincare bán mỹ phẩm lành tính online. Khách hay hỏi giá, loại da và phí ship."
            : "May Skincare sells gentle skincare online. Customers ask about prices, skin types and delivery.",
        );
      await page.keyboard.press("Enter");
      await page.waitForTimeout(6000);
    },
    marks: [
      { id: "answer", target: "text=/^(Question|Câu) \\d+/", up: 1, pad: 2 },
      { id: "progress", target: "text=/^(Question|Câu) \\d+/", pad: 4 },
      {
        id: "next",
        target: "role=button[name=/^(Next|Tiếp theo|Tiếp|Sau)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "agent-page",
    path: "/:ws/chatbot/:agent",
    marks: [
      {
        id: "head",
        target: "text=/^(Answers on|Trả lời trên)/ >> nth=0",
        up: 2,
        pad: 4,
      },
      { id: "tabs", target: "role=tablist >> nth=0", pad: 4 },
      {
        id: "stats",
        target: "text=/^(Conversations \\(7 days\\)|Hội thoại 7 ngày)$/",
        up: 3,
        pad: 4,
      },
      {
        id: "channels",
        target: "text=/^(Channels it answers on|Kênh đang trả lời)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "test-chat",
        target: "text=/^(Test Chat|Chat thử)$/ >> nth=0",
        up: 3,
        pad: 2,
      },
    ],
  },
  {
    name: "agent-replies",
    path: "/:ws/chatbot/:agent?tab=behaviour",
    marks: [
      {
        id: "profile",
        target: "text=/^(Agent profile|Hồ sơ agent)$/",
        up: 3,
        pad: 4,
      },
      {
        id: "builder",
        target: "text=/^(Edit with builder|Chỉnh sửa bằng trình tạo)$/",
        pad: 4,
      },
      {
        id: "messages",
        target: "text=/^(Messages|Tin nhắn)$/ >> nth=0",
        up: 3,
        pad: 4,
      },
    ],
  },
  {
    name: "knowledge-base",
    path: "/:ws/knowledge-base",
    marks: [
      {
        id: "learned",
        target: "text=/^(Your agent has learned|Agent đã học)/",
        pad: 4,
      },
      {
        id: "add",
        target: "main >> text=/^(File|Tệp)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "status",
        target: "role=columnheader[name=/^(Status|Trạng thái)$/]",
        to: "text=/^(Learning|Đang học)$/",
        pad: 2,
      },
      {
        id: "inuse",
        target: "role=columnheader[name=/^(In use|Đang dùng)$/]",
        pad: 2,
      },
    ],
  },
  {
    name: "knowledge-base-create",
    path: "/:ws/knowledge-base",
    setup: async (page) => {
      await page
        .getByText(/^(File|Tệp)$/)
        .first()
        .click();
      await page.getByRole("dialog").waitFor();
      await page.waitForTimeout(1000);
    },
    marks: [
      {
        id: "type",
        target: "[role=dialog] >> text=/^(File|Tệp)$/ >> nth=0",
        up: 3,
        pad: 4,
      },
      { id: "formats", target: "text=/JPG, PNG, WEBP/ >> nth=0", pad: 4 },
    ],
  },
  {
    name: "agent-knowledge-add",
    path: "/:ws/chatbot/:agent?tab=knowledge",
    setup: async (page) => {
      await page
        .getByRole("button", { name: /^(Add|Thêm)$/ })
        .first()
        .click();
      await page.getByRole("dialog").getByRole("row").nth(1).waitFor();
      // Tick an item that is not linked yet so the save button shows.
      await page
        .getByRole("dialog")
        .getByRole("row")
        .filter({ hasText: /Vitamin C|vitamin C/ })
        .getByRole("checkbox")
        .click();
    },
    marks: [
      { id: "items", target: "[role=dialog] >> role=table", pad: 2 },
      {
        id: "save",
        target: "[role=dialog] >> role=button[name=/^(Add|Thêm)/] >> nth=-1",
        pad: 4,
      },
    ],
  },
  {
    name: "agent-followup-rules",
    path: "/:ws/chatbot/:agent",
    setup: async (page) => {
      // A local API lists no models without OpenRouter: show the agent's one.
      const models = [
        {
          id: "deepseek-v4-flash",
          name: "DeepSeek V4 Flash",
          provider: "deepseek",
          contextLength: null,
        },
      ];

      await page.route(/\/chatbots\/models/, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ statusCode: 200, data: models }),
        }),
      );
      await navigate(page, "/edit/handoff");
      const rules = page
        .getByRole("dialog")
        .locator("[contenteditable=true]")
        .first();
      await rules.waitFor();
      if (!(await rules.innerText()).trim()) {
        const vi = await page
          .getByText(/^Quy tắc nhắc hẹn/)
          .count()
          .then((n) => n > 0);
        await rules.click();
        await page.keyboard.type(
          vi
            ? "- Khách nhờ nhắc thì hẹn đúng giờ khách muốn.\nĐặt lịch mà chưa cọc thì nhắc sau 24 giờ.\nKhông nhắc hai lần cho cùng một việc."
            : "- If the customer asks for a reminder, set it for that time.\nIf a booking has no deposit yet, remind after 24 hours.\nNever remind twice about the same thing.",
        );
      }
    },
    marks: [
      {
        id: "rules",
        target: "[role=dialog] >> text=/^(Follow-up rules|Quy tắc nhắc hẹn)/",
        to: "[role=dialog] [contenteditable=true] >> nth=0",
        pad: 6,
      },
      {
        id: "nudge",
        target:
          "[role=dialog] >> text=/^(Nudge customers who asked the price|Nhắc khách hỏi giá chưa mua)$/",
        up: 3,
        pad: 4,
      },
    ],
  },
  {
    name: "followups",
    path: "/:ws/followups",
    marks: [
      { id: "tabs", target: "role=tablist", pad: 4 },
      {
        id: "failed",
        target: "text=/^(Couldn't send|Gửi lỗi)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "open",
        target: "role=link[name=/^(Open chat|Mở chat)$/] >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "channel-list",
    path: "/:ws/accounts",
    marks: [
      {
        id: "connect",
        target: "text=/^(Connect a channel|Kết nối kênh)$/",
        pad: 4,
      },
      {
        id: "card",
        target: "main article >> nth=0",
        pad: 2,
      },
      {
        id: "agent",
        target: "text=/^(Choose an agent|Chọn agent)$/",
        pad: 4,
      },
    ],
  },
  {
    name: "channel-platforms",
    path: "/:ws/accounts/create",
    marks: [
      {
        id: "steps",
        target: "text=/^(Select Platform|Chọn nền tảng)$/ >> nth=0",
        up: 2,
        pad: 2,
      },
      { id: "facebook", target: "text=/^Facebook$/", up: 2, pad: 2 },
      { id: "website", target: "text=/^Website$/", up: 2, pad: 2 },
      { id: "roadmap", target: "text=/^TikTok Shop$/", up: 2, pad: 2 },
    ],
  },

  {
    name: "tool-types",
    path: "/:ws/tools/new",
    marks: [
      {
        id: "http",
        target: "text=/^(HTTP Tool|Công cụ HTTP)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "mcp",
        target: "text=/^(Custom MCP|MCP tự cấu hình)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "marketplace",
        target: "text=/^(Marketplace|Kho công cụ)$/",
        nth: 0,
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "tool-http-form",
    path: "/:ws/tools/new",
    setup: async (page) => {
      await page.getByText(/^(HTTP Tool|Công cụ HTTP)$/).click();
      await page.getByText(/^(Auth type|Loại xác thực)$/).waitFor();
    },
    marks: [
      {
        id: "about",
        target: "text=/^(Name|Tên)$/",
        up: 1,
        to: "textarea >> nth=0",
        pad: 6,
      },
      {
        id: "request",
        target: "text=/^(Method|Phương thức)$/",
        up: 1,
        to: "input[placeholder*='api.example.com']",
        pad: 6,
      },
      {
        id: "schema",
        target: "text=/^(Input schema \\(JSON\\)|Lược đồ đầu vào \\(JSON\\))$/",
        up: 1,
        pad: 4,
      },
      { id: "headers", target: "text=/^Headers \\(JSON\\)/", up: 1, pad: 4 },
      {
        id: "auth",
        target: "text=/^(Auth type|Loại xác thực)$/",
        up: 1,
        pad: 4,
      },
    ],
  },
  {
    name: "tool-mcp-form",
    path: "/:ws/tools/new",
    setup: async (page) => {
      await page.getByText(/^(Custom MCP|MCP tự cấu hình)$/).click();
      // Bearer token shows the credential field.
      await page.getByRole("combobox").last().click();
      await page.getByRole("option", { name: "Bearer token" }).click();
      await page.waitForTimeout(500);
    },
    marks: [
      {
        id: "url",
        target: "text=/^(MCP server URL|URL máy chủ MCP)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "auth",
        target: "text=/^(Auth type|Loại xác thực)$/",
        up: 1,
        to: "input[type=password]",
        pad: 6,
      },
    ],
  },
  {
    name: "tool-marketplace-install",
    path: "/:ws/tools",
    setup: async (page) => {
      // Demo data: a Composio app, since a local API has no Composio key.
      const toolkit = {
        slug: "googlesheets",
        name: "Google Sheets",
        meta: {
          description:
            "Google Sheets is a cloud spreadsheet tool for creating, editing and sharing spreadsheets.",
          logo: "",
          categories: [{ id: "productivity", name: "Productivity" }],
        },
      };

      const access = {
        provider: "composio",
        requiresSignIn: true,
        scopes: ["https://www.googleapis.com/auth/spreadsheets"],
        actions: [
          {
            name: "GOOGLESHEETS_BATCH_GET",
            label: "Batch get spreadsheet",
            description:
              "Read values from one or more ranges of a spreadsheet.",
            destructive: false,
          },
          {
            name: "GOOGLESHEETS_LOOKUP_SPREADSHEET_ROW",
            label: "Look up spreadsheet row",
            description: "Find the first row where a column matches a value.",
            destructive: false,
          },
          {
            name: "GOOGLESHEETS_SPREADSHEETS_VALUES_APPEND",
            label: "Append values",
            description: "Add rows of values after the last row of a sheet.",
            destructive: false,
          },
          {
            name: "GOOGLESHEETS_CLEAR_VALUES",
            label: "Clear values",
            description: "Clear the values of a range, keeping its formatting.",
            destructive: true,
          },
        ],
      };

      const ok = (data) => ({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ statusCode: 200, data }),
      });

      await page.route(
        /\/marketplace\/toolkits\/googlesheets\/access/,
        (route) => route.fulfill(ok(access)),
      );
      await page.route(/\/marketplace\/toolkits\/googlesheets(\?|$)/, (route) =>
        route.fulfill(ok(toolkit)),
      );
      await navigate(page, "/marketplace/googlesheets");
      await page
        .getByText(/Batch get spreadsheet/)
        .first()
        .waitFor();
    },
    marks: [
      {
        id: "scopes",
        target: "text=/^(Access it asks for|Quyền truy cập được yêu cầu)$/",
        up: 1,
        pad: 2,
      },
      {
        id: "actions",
        target: "text=/^(What it can do|Công cụ này làm được gì)/",
        up: 1,
        pad: 2,
      },
      {
        id: "install",
        target: "role=button[name=/^(Install|Cài đặt)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "customer-tags",
    path: "/:ws/customer-tags",
    marks: [
      {
        id: "create",
        target: "role=button[name=/^(Create tag|Tạo nhãn)$/]",
        pad: 4,
      },
      {
        id: "action",
        target: "th >> text=/^(When the agent tags|Khi agent gắn nhãn)$/",
        to: "text=/^(Hand off to staff|Chuyển cho nhân viên)$/ >> nth=-1",
        pad: 4,
      },
      {
        id: "customers",
        target: "th >> text=/^(Customers|Khách)$/",
        to: "role=link[name=/^\\d+ (customers?|khách)$/] >> nth=-1",
        pad: 4,
      },
    ],
  },
  {
    name: "customer-list",
    path: "/:ws/customers",
    marks: [
      {
        id: "filter",
        target: "role=button[name=/^(Add Filter|Thêm bộ lọc)$/]",
        pad: 4,
      },
      {
        id: "stage",
        target: "role=columnheader[name=/^(Stage|Giai đoạn)$/]",
        pad: 2,
      },
      { id: "row", target: "main tbody tr >> nth=0", pad: 2 },
    ],
  },
  {
    name: "customer-page",
    path: "/:ws/customers/c2",
    marks: [
      { id: "head", target: "main h1 >> nth=0", up: 3, pad: 4 },
      { id: "tabs", target: "role=tablist", pad: 4 },
      {
        id: "stats",
        target: "text=/^(Purchases|Mua hàng)$/ >> nth=0",
        up: 3,
        pad: 4,
      },
      {
        id: "upcoming",
        target: "h2 >> text=/^(Coming up|Sắp tới)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "profile",
        target: "text=/^(Details|Thông tin)$/ >> nth=0",
        up: 3,
        pad: 4,
      },
    ],
  },
  {
    name: "customer-suggestions",
    path: "/:ws/customers/suggestions",
    marks: [
      {
        id: "nav",
        target: "role=link[name=/^(Duplicates|Hồ sơ trùng)/]",
        pad: 4,
      },
      { id: "status", target: "role=tablist", pad: 4 },
      {
        id: "review",
        target: "text=/^(Review and merge|Xem và gộp)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "customer-merge",
    path: "/:ws/customers/suggestions/ms1",
    marks: [
      {
        id: "choose",
        target: "h3 >> text=/^(Pick what to keep|Chọn thông tin giữ lại)$/",
        up: 2,
        pad: 6,
      },
      {
        id: "after",
        target: "text=/^(After the merge|Sau khi gộp)/",
        up: 1,
        pad: 6,
      },
      {
        id: "merge",
        target: "role=button[name=/^(Merge into|Gộp vào)/]",
        pad: 4,
      },
    ],
  },
  {
    name: "skills",
    path: "/:ws/skills",
    marks: [
      { id: "create", target: "text=/^(Create|Tạo mới)$/", up: 1, pad: 2 },
      { id: "skill", target: "text=/^Refund policy$/", up: 1, pad: 4 },
    ],
  },
  {
    name: "skill-create",
    path: "/:ws/skills/create",
    marks: [
      {
        id: "templates",
        target: "text=/^(Get started with|Bắt đầu với)$/",
        up: 1,
        pad: 6,
      },
    ],
  },
  {
    name: "skill-steps",
    path: "/:ws/skills/create",
    setup: async (page) => {
      await page
        .getByRole("button", { name: /^(Order status|Tình trạng đơn hàng)$/ })
        .click();
      // The steps sit below the fold: bring them to the top of the modal.
      await page
        .getByText(/^(Instructions|Hướng dẫn)$/)
        .evaluate((el) => el.scrollIntoView());
    },
    marks: [
      { id: "step", target: "text=/^(Ask|Hỏi)$/", up: 2, pad: 4 },
      { id: "if", target: "text=/^(If|Nếu)$/", up: 2, pad: 4 },
      // Scoped to the modal: the sidebar also has a "Công cụ" link.
      {
        id: "tool",
        target: "[role=dialog] >> text=/^(Tool|Công cụ)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "add",
        target: "role=button[name=/^(Add step|Thêm bước)$/]",
        pad: 4,
      },
    ],
  },
  {
    // The cookbook tutorial's spa booking skill, filled in through the
    // "Book an appointment" template.
    name: "skill-tutorial",
    path: "/:ws/skills/create",
    setup: async (page) => {
      const cookies = await page.context().cookies();

      const vi = cookies.some(
        (c) => c.name === "medusa_admin_language" && c.value === "vi",
      );

      const t = vi
        ? {
            name: "Đặt lịch spa",
            description:
              "Dùng khi khách muốn đặt một dịch vụ hoặc hỏi giờ còn trống.",
            rule: "Không bao giờ hứa giảm giá hay một mức giá chưa kiểm tra.",
            steps: [
              "Dịch vụ khách muốn làm.",
              "Ngày và giờ.",
              "Giờ hẹn ngoài 9:00 đến 18:00.",
              "Giờ mở cửa.",
              "Giờ khác.",
              "Tên và số điện thoại.",
              "Tóm tắt lịch hẹn để khách xác nhận.",
              "Dịch vụ là gói trên 1.000.000đ.",
              "Bạn vui lòng chuyển khoản cọc 100.000đ vào tài khoản 0123456789, Spa Hoa Xinh. Lịch của bạn được giữ khi spa nhận được cọc.",
              "Lịch mới",
            ],
          }
        : {
            name: "Spa booking",
            description:
              "Use when the customer wants to book a service or asks for a free time.",
            rule: "Never promise a discount or a price you have not checked.",
            steps: [
              "The service they want.",
              "The day and time.",
              "The time is outside 9:00 to 18:00.",
              "The opening hours.",
              "Another time.",
              "Their name and phone number.",
              "A summary of the booking to confirm.",
              "The service is a package over 1,000,000đ.",
              "Please transfer a 100,000đ deposit to account 0123456789, Spa Hoa Xinh. Your booking is held once we receive it.",
              "New booking",
            ],
          };

      const s = t.steps;

      const skill = {
        name: t.name,
        description: t.description,
        guardrails: [t.rule],
        format: "STEPS",
        steps: [
          { id: "service", type: "ask", text: s[0] },
          { id: "time", type: "ask", text: s[1] },
          {
            id: "hours",
            type: "if",
            branches: [
              {
                id: "hours-out",
                condition: s[2],
                steps: [
                  { id: "hours-tell", type: "tell", text: s[3] },
                  { id: "hours-ask", type: "ask", text: s[4] },
                ],
              },
            ],
          },
          { id: "name", type: "ask", text: s[5] },
          { id: "confirm", type: "tell", text: s[6] },
          {
            id: "deposit",
            type: "if",
            branches: [
              {
                id: "deposit-yes",
                condition: s[7],
                steps: [{ id: "deposit-say", type: "say", text: s[8] }],
              },
            ],
          },
          { id: "tag", type: "tool", toolId: "system:add_tag", action: s[9] },
        ],
      };

      await page.route(/\/skill\/[0-9a-f-]{36}(\?|$)/, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.data = { ...json.data, ...skill };
        await route.fulfill({ response, json });
      });
      await page
        .getByRole("button", { name: /^(Book an appointment|Đặt lịch hẹn)$/ })
        .click();
      await page.getByText(s[8]).waitFor();
      // Start at the instructions, so all seven steps fit.
      await page
        .getByText(/^(Instructions|Hướng dẫn)$/)
        .evaluate((el) => el.scrollIntoView());
    },
    marks: [
      { id: "if", target: "[role=dialog] >> text=/^(If|Nếu)$/", up: 2, pad: 4 },
      {
        id: "say",
        target: "[role=dialog] >> text=/^(Say|Nói)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "tool",
        target: "[role=dialog] >> text=/^(Tool|Công cụ)$/",
        up: 2,
        pad: 4,
      },
    ],
  },
  {
    name: "skill-tool-picker",
    path: "/:ws/skills/create",
    setup: async (page) => {
      // Demo data: an MCP tool next to the workspace's HTTP tools.
      const mcp = {
        id: "00000000-0000-4000-8000-000000000001",
        kind: "MCP",
        name: "google-calendar",
        slug: "google-calendar",
        displayName: "Google Calendar",
        status: "ACTIVE",
      };

      await page.route(/\/tool\?/, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.data = [...(json.data ?? []), mcp];
        await route.fulfill({ response, json });
      });

      const template = page.getByRole("button", {
        name: /^(Talk to a person|Gặp nhân viên)$/,
      });

      await template.waitFor();
      await template.click();
      await page
        .getByRole("button", { name: /^(Add step|Thêm bước)$/ })
        .last()
        .click();
      await page
        .getByRole("menuitem")
        .filter({ hasText: /Tool|Công cụ/ })
        .click();
      const picker = page.getByRole("combobox").last();
      // Near the top, so the list opens below the picker.
      await picker.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await picker.click();
      const calendar = page.getByRole("option", { name: /Google Calendar/ });
      await calendar.waitFor();
      // Built-in actions come first: scroll the list to the workspace's tools.
      await calendar.evaluate((el) => el.scrollIntoView({ block: "end" }));
    },
    marks: [
      { id: "search", target: "role=combobox >> nth=-1", up: 1, pad: 2 },
      {
        id: "tools",
        target: "role=option[name=/HTTP/] >> nth=0",
        to: "role=option[name=/Google Calendar/]",
        pad: 2,
      },
    ],
  },
  {
    name: "usage",
    path: "/:ws/usage",
    setup: async (page) => {
      // The debug card only exists in development builds.
      await page.evaluate(() => {
        const heading = [...document.querySelectorAll("main *")].find(
          (el) =>
            el.childElementCount === 0 && /^Debug/.test(el.textContent ?? ""),
        );

        heading
          ?.closest("section, [class*=shadow], [class*=rounded]")
          ?.remove();
      });
    },
    marks: [
      { id: "range", target: "role=combobox", pad: 4 },
      { id: "plan", target: "text=/^(Plan)$/", up: 3, pad: 2 },
      {
        id: "breakdown",
        target: "text=/^(Daily usage|Usage theo ngày)$/",
        up: 1,
        to: "text=/^(By platform|Theo platform)$/",
        pad: 4,
      },
      {
        id: "alerts",
        target: "text=/^(Alert settings|Cấu hình cảnh báo)$/",
        up: 0,
        pad: 6,
      },
    ],
  },
  {
    name: "api-keys",
    path: "/:ws/settings/client-credentials",
    marks: [
      { id: "nav", target: "role=link[name=/^API keys?$/]", pad: 4 },
      {
        id: "quickstart",
        target:
          "main >> text=/^(Connect an AI client with MCP|Kết nối AI client qua MCP)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "create",
        target: "main >> role=button[name=/^(Create API key|Tạo API key)$/]",
        pad: 4,
      },
    ],
  },
  {
    // Creates a key each run, so capture it after "api-keys".
    name: "api-key-created",
    path: "/:ws/settings/client-credentials",
    setup: async (page) => {
      await page
        .getByRole("main")
        .getByRole("button", { name: /^(Create API key|Tạo API key)$/ })
        .click();
      const drawer = page.getByRole("dialog");
      await drawer.locator("input").first().fill("Claude Code");
      await drawer.getByRole("button", { name: /^(Create|Tạo mới)$/ }).click();
      await drawer.getByText(/^(MCP config|Cấu hình MCP)$/).waitFor();
      // The success toast covers the drawer title until it closes.
      await page
        .getByText(/^(API key created\.|Đã tạo API key\.)$/)
        .waitFor({ state: "hidden", timeout: 15000 });
    },
    marks: [
      {
        id: "warning",
        target: "[role=dialog] >> text=/^(Copy it now|Hãy sao chép ngay)/",
        pad: 4,
      },
      {
        id: "copy",
        target: "[role=dialog] >> text=/^API key$/",
        up: 2,
        pad: 4,
      },
      {
        id: "config",
        target: "[role=dialog] >> text=/^(MCP config|Cấu hình MCP)$/",
        up: 2,
        pad: 4,
      },
      { id: "saved", target: "[role=dialog] >> role=checkbox", up: 1, pad: 4 },
    ],
  },
  {
    name: "workspace-settings",
    path: "/:ws/settings/workspace",
    marks: [
      {
        id: "nav",
        target: "role=link[name=/^(General|Chung)$/]",
        to: "role=link[name=/^API keys?$/]",
        pad: 6,
      },
      { id: "edit", target: "main >> text=/^(Edit|Chỉnh sửa)$/", pad: 4 },
      {
        id: "danger",
        target: "main >> text=/^(Danger zone|Vùng nguy hiểm)$/",
        up: 2,
      },
    ],
  },
  {
    name: "team-invite",
    path: "/:ws/settings/members",
    setup: async (page) => {
      await page
        .getByRole("main")
        .getByRole("button", { name: /^(Invite member|Mời)$/ })
        .click();
      await page.locator("[role=alertdialog] input").waitFor();
      await page.waitForTimeout(1500);
    },
    marks: [
      { id: "search", target: "[role=alertdialog] >> input", up: 1, pad: 2 },
      {
        id: "code",
        target:
          "[role=alertdialog] >> text=/^(Secret Invitation Code|Mã mời):/",
        up: 1,
        pad: 4,
      },
    ],
  },
  {
    name: "role-create",
    path: "/:ws/settings/roles/create",
    setup: async (page) => {
      await page.locator("input[name=name]").fill("Sales staff");
      await page.getByRole("checkbox", { name: /^Agent$/ }).click();
      await page
        .getByRole("checkbox", { name: /^(Customer|Khách hàng)$/ })
        .click();
    },
    marks: [
      { id: "name", target: "input[name=name]", pad: 4 },
      {
        id: "permissions",
        target: "text=/^(Permissions|Quyền hạn)$/",
        up: 2,
        pad: 6,
      },
    ],
  },
  {
    name: "billing",
    path: "/:ws/settings/billing",
    marks: [
      {
        id: "plan",
        target: "main >> text=/^(Plan|Gói)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "change",
        target: "main >> role=button[name=/^(Change plan|Đổi gói)$/]",
        pad: 4,
      },
      {
        id: "history",
        target: "main >> text=/^(Payment history|Lịch sử thanh toán)$/",
        up: 1,
        pad: 2,
      },
    ],
  },
  {
    name: "account-profile",
    path: "/settings/profile",
    marks: [
      {
        id: "nav",
        target: "role=link[name=/^(Profile|Hồ sơ)$/]",
        to: "role=link[name=/^(Sessions|Phiên đăng nhập)$/]",
        pad: 6,
      },
      {
        id: "mfa",
        target: "main >> text=/^(Two-step verification|Xác minh hai bước)$/",
        up: 3,
        pad: 2,
      },
      {
        id: "export",
        target:
          "main >> text=/^(Download my data|Tải dữ liệu của tôi)$/ >> nth=0",
        up: 3,
        pad: 2,
      },
      {
        id: "delete",
        target: "main >> text=/^(Delete account|Xóa tài khoản)$/",
        up: 3,
        pad: 2,
      },
    ],
  },
  {
    name: "account-preferences",
    path: "/settings/preferences",
    setup: async (page) => {
      // Headless Chromium reports notifications as blocked, which the page
      // would show; capture what a new visitor sees instead.
      await page.addInitScript(() =>
        Object.defineProperty(Notification, "permission", {
          get: () => "default",
        }),
      );
      await page.reload({ waitUntil: "load" });
      await page.waitForTimeout(3500);
      await page.addStyleTag({
        content:
          "*{animation:none!important;transition:none!important}.tsqd-parent-container,[data-agentation-portal],agentation-toolbar{display:none!important}",
      });
      await page
        .getByText(/^(Notifications|Thông báo)$/)
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(500);
    },
    marks: [
      {
        id: "general",
        target: "main >> text=/^(Language|Ngôn ngữ)$/",
        up: 1,
        to: "main >> text=/^(System|Hệ thống)$/",
        pad: 4,
      },
      {
        id: "notifications",
        target: "main >> text=/^(Notifications|Thông báo)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "app",
        target: "main >> text=/^(Ecbot app|Ứng dụng Ecbot)$/",
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-todos",
    path: "/:ws/marketing",
    marks: [
      {
        id: "summary",
        target: "[data-testid=overview-summary]",
        pad: 4,
      },
      {
        id: "jobs",
        target: "[data-testid=overview-job] >> nth=0",
        to: "[data-testid=overview-job] >> nth=-1",
        pad: 2,
      },
      {
        id: "send",
        target: "main >> text=/^(Follow up with offer|Nhắc kèm ưu đãi)$/",
        pad: 4,
      },
      {
        id: "occasion",
        target:
          "main >> text=/^(Ask AI to write a post|Nhờ AI viết bài)$/ >> nth=0",
        pad: 4,
      },
      {
        id: "menu",
        target: "main button[aria-haspopup=menu] >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-results",
    path: "/:ws/marketing",
    setup: async (page) => scrollToStart(page, /^(Results|Kết quả)$/),
    marks: [
      {
        id: "range",
        target: "role=combobox[name=/^(Date range|Khoảng ngày)$/]",
        pad: 4,
      },
      { id: "cards", target: "[data-testid=overview-results]", pad: 2 },
      { id: "arrivals", target: "[data-testid=overview-arrivals]", pad: 2 },
    ],
  },

  {
    name: "marketing-send",
    path: "/:ws/marketing/send/ASKED_PRICE",
    setup: async (page) => {
      await page
        .getByRole("dialog")
        .getByText(/^(Drafted by Ecbot|Ecbot soạn sẵn)$/)
        .waitFor();
      await page.waitForTimeout(800);
    },
    marks: [
      {
        id: "audience",
        target: "[role=dialog] >> text=/^(Who gets it|Gửi cho ai)$/",
        to: "[role=dialog] >> text=/^(Ecbot left out|Ecbot đã bỏ)/",
        pad: 6,
      },
      {
        id: "offer",
        target: "[role=dialog] >> text=/^(Offer|Ưu đãi)/ >> nth=0",
        to: "[role=dialog] >> role=textbox >> nth=0",
        pad: 6,
      },
      {
        id: "message",
        target: "[role=dialog] >> [contenteditable=true]",
        pad: 4,
      },
      {
        id: "mode",
        target: "[role=dialog] >> role=radiogroup >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-send-customers",
    path: "/:ws/marketing/send/ASKED_PRICE",
    setup: async (page) => {
      await page
        .getByRole("dialog")
        .getByText(/^(Drafted by Ecbot|Ecbot soạn sẵn)$/)
        .waitFor();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /Messenger|Facebook/ })
        .first()
        .click();
      await page.getByRole("dialog").last().getByRole("row").nth(1).waitFor();
      await page
        .getByRole("dialog")
        .last()
        .getByRole("checkbox")
        .nth(2)
        .click();
      await page.waitForTimeout(600);
    },
    marks: [
      {
        id: "table",
        target: "[role=dialog] >> nth=-1 >> role=table",
        pad: 2,
      },
      {
        id: "unticked",
        target:
          "[role=dialog] >> nth=-1 >> text=/(customers, except|khách, trừ)/",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-campaigns",
    path: "/:ws/marketing/sends",
    marks: [
      { id: "list", target: "main >> role=table", pad: 2 },
      {
        id: "status",
        target: "main >> role=switch >> nth=0",
        pad: 4,
      },
      {
        id: "create",
        target: "main >> text=/^(Create campaign|Tạo chiến dịch)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-campaign",
    path: "/:ws/marketing/sends/s1",
    marks: [
      {
        id: "stats",
        target: "main >> text=/^(Sent|Đã gửi)$/ >> nth=0",
        up: 2,
        pad: 2,
      },
      {
        id: "channels",
        target: "main >> text=/^(Results by channel|Kết quả theo kênh)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "notsent",
        target: "main >> text=/^(Not sent|Không gửi được)$/ >> nth=0",
        up: 2,
        pad: 2,
      },
      {
        id: "actions",
        target: "main >> text=/^(Duplicate|Nhân bản)$/",
        to: "main >> text=/^(Turn off auto-send|Tắt tự gửi)$/",
        pad: 6,
      },
    ],
  },
  {
    name: "marketing-custom",
    path: "/:ws/marketing/custom",
    setup: async (page) => {
      await page
        .getByRole("dialog")
        .getByRole("button", {
          name: /^(Asked price, didn't buy|Hỏi giá chưa mua)$/,
        })
        .click();
      await page.waitForTimeout(1200);
    },
    marks: [
      {
        id: "templates",
        target:
          "[role=dialog] >> text=/^(Start from a template|Bắt đầu nhanh từ mẫu)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "conditions",
        target: "[role=dialog] >> text=/^(Customers match|Khách khớp)/",
        to: "[role=dialog] >> role=button[name=/^(Remove condition|Bỏ điều kiện)$/] >> nth=-1",
        pad: 8,
      },
      {
        id: "count",
        target: "[role=dialog] >> text=/^(Will send to|Sẽ gửi cho)$/",
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-custom-flow",
    path: "/:ws/marketing/custom",
    setup: async (page) => {
      const d = page.getByRole("dialog");
      await d
        .getByRole("button", {
          name: /^(Asked price, didn't buy|Hỏi giá chưa mua)$/,
        })
        .click();
      await page.waitForTimeout(1000);
      const next = d.getByRole("button", {
        name: /^(Continue|Next|Tiếp tục|Tiếp theo)$/,
      });
      await next.click();
      await d
        .getByText(/^(Add message|Thêm tin)$/)
        .first()
        .click();
      await page.waitForTimeout(800);
      await d.locator("[contenteditable=true]").first().click();
      await page.keyboard.type(
        (await page.getByText(/^Tiếp thị$/).count()) > 0
          ? "Chị ơi, ưu đãi tặng mặt nạ còn tới Chủ nhật này thôi ạ."
          : "Just a reminder: the free mask offer ends this Sunday.",
      );
      await page.waitForTimeout(500);
      await next.click();
      await d
        .getByText(/^(Steps|Các bước)$/)
        .first()
        .waitFor();
      await page.waitForTimeout(800);
    },
    marks: [
      {
        id: "mode",
        target: "[role=dialog] >> role=radiogroup >> nth=0",
        pad: 4,
      },
      {
        id: "flow",
        target: "[role=dialog] >> text=/^(Steps|Các bước)$/",
        up: 1,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-settings",
    path: "/:ws/marketing/settings",
    setup: async (page) => {
      await page.getByRole("dialog").getByRole("textbox").first().waitFor();
      await page.waitForTimeout(600);
    },
    marks: [
      {
        id: "hours",
        target:
          "[role=dialog] >> text=/^(Hours offers can go out|Giờ được gửi tin ưu đãi)$/",
        up: 1,
        pad: 2,
      },
      {
        id: "cap",
        target:
          "[role=dialog] >> text=/^(Most offers per customer|Số tin ưu đãi tối đa cho mỗi khách)$/",
        up: 1,
        pad: 2,
      },
      {
        id: "rest",
        target:
          "[role=dialog] >> text=/^(Let customers rest when they don't reply|Cho khách tạm nghỉ khi không trả lời)$/",
        up: 1,
        pad: 2,
      },
      {
        id: "keywords",
        target:
          "[role=dialog] >> text=/^(Stop keywords|Từ khóa dừng nhận tin)$/",
        up: 2,
        pad: 2,
      },
    ],
  },

  {
    name: "marketing-customers",
    path: "/:ws/marketing",
    setup: async (page) =>
      scrollToStart(page, /^(Your customers|Khách của bạn)/),
    marks: [
      {
        id: "stages",
        target: "role=heading[name=/^(Your customers|Khách của bạn)/]",
        up: 2,
        pad: 2,
      },
      {
        id: "moves",
        target: "role=heading[name=/^(Stage moves|Khách chuyển giai đoạn)/]",
        up: 2,
        pad: 2,
      },
      {
        id: "nudges",
        target:
          "role=heading[name=/^(Bot nudges to customers who asked the price|Bot tự nhắc khách hỏi giá)$/]",
        to: "text=/^(The customer wrote first or the bot saw no need|Khách nhắn trước hoặc bot thấy không cần nhắn)$/",
        pad: 6,
      },
    ],
  },
  {
    name: "marketing-funnel",
    path: "/:ws/marketing",
    setup: async (page) =>
      scrollToStart(
        page,
        /^(Customers who reached each stage|Khách đã đi qua mỗi giai đoạn)$/,
      ),
    marks: [
      {
        id: "funnel",
        target:
          "role=heading[name=/^(Customers who reached each stage|Khách đã đi qua mỗi giai đoạn)$/]",
        up: 2,
        pad: 2,
      },
    ],
  },

  {
    name: "marketing-panel",
    path: "/:ws/conversations/conv1",
    setup: async (page) => {
      await scrollToStart(page, /^(Marketing|Tiếp thị)$/);
    },
    marks: [
      {
        id: "edit",
        target: "role=button[name=/^(Change stage|Đổi giai đoạn)$/]",
        pad: 4,
      },
      {
        id: "stage",
        target: "text=/^(Stage|Giai đoạn)$/ >> nth=-1",
        up: 1,
        pad: 2,
      },
      {
        id: "reaction",
        target: "text=/^(Product groups|Nhóm hàng|Với nhóm hàng)$/ >> nth=-1",
        up: 1,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-edit",
    path: "/:ws/conversations/conv1",
    setup: async (page) => {
      await page
        .getByRole("button", { name: /^(Change stage|Đổi giai đoạn)$/ })
        .click();
      await page.waitForTimeout(800);
    },
    marks: [
      {
        id: "stage",
        target: "role=dialog >> text=/^(Stage|Giai đoạn)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "permission",
        target: "role=dialog >> text=/^(Offers|Nhận ưu đãi)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "hostile",
        target: "role=dialog >> text=/^(Customer is upset|Khách khó chịu)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "reason",
        target: "role=dialog >> text=/^(Reason|Lý do)$/",
        up: 1,
        pad: 4,
      },
    ],
  },
  {
    name: "customer-facts",
    path: "/:ws/conversations/conv1",
    setup: async (page) => {
      await scrollToStart(page, /^(Details|Thông tin)$/);
    },
    marks: [
      {
        id: "facts",
        target: "h3 >> text=/^(Remembered|Ghi nhớ)$/",
        up: 3,
        pad: 4,
      },
      {
        id: "add",
        target: "role=button[name=/^(Add a fact|Thêm ghi nhớ)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "today",
    path: "/:ws/dashboard",
    marks: [
      { id: "summary", target: "main h1 >> nth=0", up: 1, pad: 4 },
      {
        id: "numbers",
        target: "text=/^(New customers|Khách mới)$/ >> nth=0",
        up: 3,
        pad: 4,
      },
      {
        id: "needs",
        target: "text=/^(Needs you|Cần bạn xử lý)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "results",
        target: "role=heading[name=/^(Results|Kết quả)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "today-new",
    path: "/:ws/dashboard",
    setup: async (page) => {
      // A workspace that just signed up: no agent, channel, chat or numbers.
      const list = {
        _metadata: {
          pagination: { page: 1, perPage: 20, total: 0, totalPage: 1 },
        },
        data: [],
      };
      const rate = { current: 0, previous: 0 };
      const at = new Date().toISOString();
      const analytics = {
        conversion: {
          generatedAt: at,
          conversionRate: rate,
          daily: [],
          byChannel: [],
          medianHoursToOrder: 0,
        },
        marketing: {
          generatedAt: at,
          positiveRate: rate,
          daily: [],
          byChannel: [],
          unhappy: [],
        },
        bot: {
          generatedAt: at,
          handoffRate: rate,
          daily: [],
          reasons: [],
          byChatbot: [],
          byChatbotPrevious: [],
        },
        customers: {
          generatedAt: at,
          tags: [],
          total: 0,
          untagged: 0,
          daily: [],
          byChannel: [],
        },
      };
      await page.route(
        /\/(chatbots|account|conversations|orders|knowledge-gaps)(\?|$)/,
        (route) =>
          route.request().method() === "GET"
            ? route.fulfill({ json: { statusCode: 200, ...list } })
            : route.fallback(),
      );
      await page.route(
        /\/analytics\/(conversion|marketing|bot|customers)(\?|$)/,
        (route) => {
          const section = new URL(route.request().url()).pathname
            .split("/")
            .pop();
          return route.fulfill({
            json: { statusCode: 200, data: analytics[section] },
          });
        },
      );
      await page.route(/\/nav-counts(\?|$)/, (route) =>
        route.fulfill({
          json: {
            statusCode: 200,
            data: {
              pendingSuggestions: 0,
              accountsNeedingAttention: 0,
              toolsNeedingAttention: 0,
              recentPriceAsks: 0,
              knowledgeGaps: 0,
              pendingOrders: 0,
            },
          },
        }),
      );
      // Reload so every number comes through the routes, then freeze motion
      // again (the capture's own freeze style goes with the reload).
      await page.reload({ waitUntil: "load" });
      await page.addStyleTag({
        content:
          "*,*::before,*::after{animation:none!important;transition:none!important}" +
          "[data-agentation-portal],agentation-toolbar,.tsqd-parent-container{display:none!important}",
      });
      await page
        .getByText(/^(Start here|Bắt đầu từ đây)$/)
        .waitFor({ timeout: 10000 });
    },
    marks: [
      {
        id: "checklist",
        target: "text=/^(Get your agent live|Đưa agent vào hoạt động)$/",
        up: 2,
        pad: 4,
      },
      {
        id: "start",
        target: "role=button[name=/^(Create agent|Tạo agent)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "knowledge-gaps",
    path: "/:ws/dashboard/knowledge-gaps",
    marks: [
      {
        id: "question",
        target: "text=/^(Question|Câu hỏi)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "answer",
        target: "text=/^(Answer|Câu trả lời)$/",
        to: "[contenteditable=true]",
        pad: 4,
      },
      {
        id: "save",
        target: "role=button[name=/^(Skip|Bỏ qua)$/]",
        to: "role=button[name=/^(Save and continue|Lưu và tiếp tục)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "conversations",
    path: "/:ws/conversations/conv2",
    marks: [
      {
        id: "quick",
        target: "text=/^(Quick filters|Lọc nhanh)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "brief",
        target: "text=/^(Brief for staff|Tóm tắt cho nhân viên)$/",
        up: 3,
        pad: 2,
      },
      {
        id: "teach",
        target: "role=link[name=/^(Teach the bot|Dạy bot)$/]",
        pad: 4,
      },
      {
        id: "resolve",
        target: "role=button[name=/^(Resolve|Đã xử lý)$/] >> nth=-1",
        pad: 4,
      },
      {
        id: "order",
        target: "text=/^(Orders to confirm|Đơn chờ chốt)$/ >> nth=-1",
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "customer-arrivals",
    path: "/:ws/marketing/arrivals",
    marks: [
      { id: "summary", target: "main h1 >> nth=0", up: 1, pad: 6 },
      {
        id: "kinds",
        target: "role=group[name=/^(Filter by kind|Lọc theo loại)$/]",
        pad: 4,
      },
      {
        id: "stats",
        target: "role=columnheader[name=/^(New customers|Khách mới)$/]",
        to: "role=columnheader[name=/^(Bought|Đã mua)$/]",
        pad: 2,
      },
    ],
  },
  {
    name: "purchases-panel",
    path: "/:ws/conversations/conv1",
    setup: async (page) => {
      const head = page
        .getByRole("button", { name: /^(Purchases|Lần mua)/ })
        .first();
      await head.click();
      await page.waitForTimeout(500);
      await head.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(500);
    },
    marks: [
      {
        id: "list",
        target: "aside ul >> nth=-1",
        pad: 2,
      },
      {
        id: "add",
        target: "role=button[name=/^(Add purchase|Thêm lần mua)$/]",
        pad: 4,
      },
    ],
  },
  {
    name: "product-groups",
    path: "/:ws/product-groups",
    marks: [
      {
        id: "cycle",
        target: "role=columnheader[name=/^(Repurchase cycle|Chu kỳ mua lại)$/]",
        pad: 2,
      },
      {
        id: "import",
        target:
          "main >> text=/^(Import purchases|Nhập lần mua từ file)$/ >> nth=0",
        pad: 4,
      },
      {
        id: "create",
        target:
          "main >> text=/^(Create product group|Tạo nhóm hàng)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "orders-pending",
    path: "/:ws/orders?tab=pending",
    marks: [
      {
        id: "review",
        target: "text=/^(Needs a check|Cần kiểm tra)$/ >> nth=0",
        pad: 2,
      },
      {
        id: "confirm",
        target: "role=button[name=/^(Close order|Chốt đơn)$/] >> nth=0",
        pad: 4,
      },
      {
        id: "maybe",
        target: "text=/^(Maybe bought|Có thể đã mua)$/ >> nth=0",
        up: 1,
        pad: 2,
      },
    ],
  },
  {
    name: "orders-closed",
    path: "/:ws/orders?tab=closed",
    marks: [
      {
        id: "day",
        target: "main >> text=/^(Today|Hôm nay) · / >> nth=0",
        up: 1,
        pad: 2,
      },
      {
        id: "filters",
        target: "role=button[name=/^(Add [Ff]ilter|Thêm bộ lọc)$/]",
        pad: 4,
      },
      {
        id: "create",
        target: "main >> text=/^(Add order|Thêm đơn)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "workspace-orders",
    path: "/:ws/settings/workspace",
    setup: async (page) => scrollToStart(page, /^(Sales|Bán hàng)$/),
    marks: [
      { id: "switch", target: "main >> role=switch >> nth=0", pad: 4 },
      {
        id: "prefix",
        target: "text=/^(Order codes start with|Mã đơn bắt đầu bằng)$/",
        up: 1,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-calendar",
    path: "/:ws/marketing/posts",
    marks: [
      { id: "parts", target: "main >> role=tablist >> nth=0", pad: 4 },
      {
        id: "views",
        target: "main >> text=/^(Week|Tuần)$/ >> nth=0",
        to: "main >> text=/^(List|Danh sách)$/ >> nth=0",
        pad: 6,
      },
      {
        id: "upnext",
        target: "main >> text=/^(Up next|Sắp đăng)$/",
        up: 1,
        pad: 2,
      },
      {
        id: "rail",
        target: "main >> text=/^(Upcoming dates|Dịp sắp tới)$/",
        to: "main >> text=/^(Add a shop date|Thêm dịp của shop)$/",
        pad: 8,
      },
      {
        id: "write",
        target: "main >> text=/^(Write a post|Soạn bài)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-suggestions",
    path: "/:ws/marketing/posts?view=list&tab=SUGGESTED",
    marks: [
      {
        id: "card",
        target:
          "main >> text=/^(Approve and schedule|Duyệt và lên lịch)$/ >> nth=0",
        up: 4,
        pad: 2,
      },
      {
        id: "approve",
        target:
          "main >> role=button[name=/^(Approve and schedule|Duyệt và lên lịch)$/] >> nth=0",
        pad: 4,
      },
      {
        id: "settings",
        target: "main >> text=/^(Suggestion settings|Cài đặt gợi ý)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-profile",
    path: "/:ws/marketing/posts?part=messages",
    marks: [
      {
        id: "used",
        target: "main >> text=/^(Used when writing:|Dùng khi viết:)$/",
        up: 1,
        pad: 4,
      },
      {
        id: "messages",
        target: "main >> text=/^(Key messages|Thông điệp chính)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "pillars",
        target: "main >> text=/^(Content pillars|Trụ cột nội dung)$/",
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-voice",
    path: "/:ws/marketing/posts?part=voice",
    marks: [
      {
        id: "how",
        target: "main >> text=/^(How it sounds|Cách nói)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "words",
        target: "main >> text=/^(Words|Từ ngữ)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "pair",
        target:
          "main >> text=/^(Right and wrong voice|Đúng giọng và sai giọng)$/",
        up: 2,
        pad: 2,
      },
    ],
  },
  {
    name: "marketing-competitors",
    path: "/:ws/marketing/posts?part=competitors",
    marks: [
      {
        id: "gaps",
        target: "main >> text=/^(Gaps|Khoảng trống)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "compare",
        target: "main >> text=/^(Compare|So sánh)$/",
        up: 2,
        pad: 2,
      },
      {
        id: "add",
        target: "main >> text=/^(Add competitor|Thêm đối thủ)$/ >> nth=0",
        pad: 4,
      },
    ],
  },
  {
    name: "marketing-suggest-settings",
    path: "/:ws/marketing/posts/suggest-settings",
    setup: async (page) => {
      await page.getByRole("dialog").getByRole("switch").first().waitFor();
      await page.waitForTimeout(600);
    },
    marks: [
      {
        id: "switch",
        target: "[role=dialog] >> role=switch >> nth=0",
        up: 1,
        pad: 4,
      },
      {
        id: "when",
        target: "[role=dialog] >> text=/^(Posts a week|Số bài mỗi tuần)$/",
        to: "[role=dialog] >> text=/^(Sun|CN)$/",
        pad: 6,
      },
      {
        id: "ideas",
        target: "[role=dialog] >> text=/^(Ideas from|Lấy ý từ)$/",
        to: "[role=dialog] >> text=/^(Holidays and sale days|Ngày lễ và ngày sale)/",
        pad: 6,
      },
    ],
  },
  {
    name: "marketing-post-channel",
    path: "/:ws/accounts/a4",
    setup: async (page) => {
      await scrollToStart(page, /^(Posting channel|Kênh đăng bài)$/);
    },
    marks: [
      { id: "channels", target: "role=radiogroup", pad: 6 },
      {
        id: "add",
        target: "text=/^(Don't see your channel|Không thấy kênh)/",
        pad: 4,
      },
    ],
  },
];
