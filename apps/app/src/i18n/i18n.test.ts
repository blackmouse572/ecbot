import { describe, expect, it } from "vitest";
import i18n, { resources } from "./index";

const en = resources.en.translation;
const vi = resources.vi.translation;

describe("i18n", () => {
  it("does not HTML-escape interpolated values (React escapes them)", () => {
    expect(
      i18n.t("agentBuilder.ui.templateAnswer", {
        lng: "en",
        name: "Restaurant & café",
      }),
    ).toBe("Template: Restaurant & café");
  });

  // Product copy style rule: the em dash reads as machine-written (#179).
  it.each([
    ["en", en],
    ["vi", vi],
  ])("%s.json has no em dash", (_, messages) => {
    expect(JSON.stringify(messages)).not.toContain("\u2014");
  });

  // Jokes and emoji ("spoiler: đều tốt cả!", 🎉) on screens about customers
  // and money read as unserious to shop owners.
  it.each([
    ["en", en],
    ["vi", vi],
  ])("%s.json has no emoji", (_, messages) => {
    expect(JSON.stringify(messages)).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

// After sign-up the page asks for the emailed code; a toast saying "log in"
// pointed new users the wrong way.
describe("sign-up success toast", () => {
  it.each([
    ["en", /code/i, /log in/i],
    ["vi", /mã/i, /đăng nhập/i],
  ])(
    "%s points to the emailed code, not to logging in",
    (lang, wants, avoids) => {
      const message = i18n.t("app.auth.register.success.message", {
        lng: lang,
      });

      expect(message).toMatch(wants);
      expect(message).not.toMatch(avoids);
    },
  );
});

// #149: the product calls the feature "Agent" everywhere. agentBuilder keeps
// "assistant" because there it names a kind of agent (personal assistant),
// and mcpConnect because there it is the user's own AI assistant (Claude,
// ChatGPT) asking for access.
describe("feature name", () => {
  const leaves = (node: unknown, path: string[] = []): [string, string][] =>
    typeof node === "string"
      ? [[path.join("."), node]]
      : Object.entries(node as object).flatMap(([key, value]) =>
          leaves(value, [...path, key]),
        );

  it.each([
    ["en", en, /\b(chatbots?|assistants?)\b/i],
    ["vi", vi, /\b(chatbot|trợ lý)/i],
  ])("%s copy never calls it a chatbot or assistant", (_, dict, pattern) => {
    const offenders = leaves(dict)
      .filter(
        ([key]) =>
          !key.startsWith("agentBuilder.") && !key.startsWith("mcpConnect."),
      )
      .filter(([, value]) => pattern.test(value))
      .map(([key]) => key);

    expect(offenders).toEqual([]);
  });
});

// A key missing from vi.json falls back to English, so Vietnamese users see
// English text. Vietnamese has no plural forms: `_other` covers `_one`.
describe("vi coverage", () => {
  const keys = (node: unknown, path: string[] = []): string[] =>
    typeof node === "string"
      ? [path.join(".")]
      : Object.entries(node as object).flatMap(([key, value]) =>
          keys(value, [...path, key]),
        );

  it("vi.json has every key en.json has", () => {
    const viKeys = new Set(keys(vi));
    const missing = keys(en)
      .map((key) => key.replace(/_one$/, "_other"))
      .filter((key) => !viKeys.has(key));

    expect(missing).toEqual([]);
  });
});

// QA gate run 6 (D9, D12): plain invite copy and real status words.
describe("invite and workspace copy", () => {
  it.each([
    ["en", "Invitation sent to lan@example.com."],
    ["vi", "Đã gửi lời mời tới lan@example.com."],
  ])("%s invite toast names the invitee", (lng, expected) => {
    expect(
      i18n.t("members.inviteMember.success", {
        lng,
        email: "lan@example.com",
      }),
    ).toBe(expected);
  });

  it.each(["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"])(
    "has en and vi text for the %s invitation status",
    (status) => {
      for (const lng of ["en", "vi"]) {
        const key = `members.invitations.status.${status}`;
        expect(i18n.t(key, { lng })).not.toBe(key);
      }
    },
  );

  it("titles the create-workspace dialog as a workspace, not an account", () => {
    expect(i18n.t("onboard.create.title", { lng: "en" })).toBe(
      "Create workspace",
    );
    expect(i18n.t("onboard.create.description", { lng: "en" })).toBe(
      "Create a new workspace",
    );
    expect(i18n.t("onboard.create.title", { lng: "vi" })).toBe(
      "Tạo không gian làm việc",
    );
    // The platform-account screen keeps its own title.
    expect(i18n.t("accounts.create.title", { lng: "en" })).toBe(
      "Create Account",
    );
  });
});

describe("join a workspace copy (QA run 7, D14)", () => {
  it.each([
    ["onboard.join.title", "Join a workspace", "Tham gia không gian làm việc"],
    [
      "onboard.join.description",
      "Enter the join code from the workspace owner.",
      "Nhập mã tham gia mà chủ không gian làm việc gửi cho bạn.",
    ],
    ["onboard.join.tabs.join", "Find workspace", "Tìm không gian làm việc"],
    ["onboard.join.fields.code", "Join code", "Mã tham gia"],
    [
      "onboard.join.fields.codeHelper",
      "Ask the workspace owner for it. Invited by email? Accept the invitation instead, so you get the role they chose.",
      "Hãy xin mã từ chủ không gian làm việc. Bạn được mời qua email? Hãy chấp nhận lời mời trong email để nhận đúng vai trò họ đã chọn.",
    ],
    ["onboard.join.success.sentRequest", "Request sent", "Đã gửi yêu cầu"],
    [
      "onboard.join.success.description",
      "The workspace owner will review your request. You'll get access once they approve it.",
      "Chủ không gian làm việc sẽ xem xét yêu cầu của bạn. Bạn sẽ có quyền truy cập khi yêu cầu được duyệt.",
    ],
    ["onboard.welcome.invited", "Have a join code?", "Bạn có mã tham gia?"],
    [
      "onboard.welcome.joinLink",
      "Join a workspace",
      "Tham gia không gian làm việc",
    ],
  ])("%s reads well in en and vi", (key, en, vi) => {
    expect(i18n.t(key, { lng: "en" })).toBe(en);
    expect(i18n.t(key, { lng: "vi" })).toBe(vi);
  });
});

// DESIGN.md, "Glossary": one spelling and one word per idea, so the same
// button never reads two ways on two screens (UI review, 6 Dec 2026).
describe("vi glossary", () => {
  const leaves = (node: unknown, path: string[] = []): [string, string][] =>
    typeof node === "string"
      ? [[path.join("."), node]]
      : Object.entries(node as object).flatMap(([key, value]) =>
          leaves(value, [...path, key]),
        );

  it.each([
    ["Hủy, not Huỷ", /huỷ/i],
    ["Xóa, not Xoá", /xoá/i],
    ["Tỷ lệ, not Tỉ lệ", /tỉ lệ/i],
    // Anywhere in a sentence; "Hủy liên kết" stays for unlinking.
    ["Kết nối kênh, not Liên kết kênh", /(?<!hủy )liên kết kênh/i],
    ["Kết nối kênh, not Liên kết tài khoản", /(?<!hủy )liên kết tài khoản/i],
    ["Tùy, not Tuỳ", /tuỳ/i],
    ["Khỏe, not Khoẻ", /khoẻ/i],
    ["Khóa, not Khoá", /khoá/i],
    ["Bộ lọc an toàn, not Guardrail", /guardrail/i],
  ])("spells it %s", (_, pattern) => {
    const offenders = leaves(vi)
      .filter(([, value]) => pattern.test(value))
      .map(([key]) => key);

    expect(offenders).toEqual([]);
  });

  // A tag is a "nhãn" everywhere. "thẻ" stays only where it is not a tag:
  // an HTML tag and a table tent card.
  const notTags = new Set([
    "accounts.create.provision.websiteWidget.snippetHint",
    "customerSources.share.qrHint",
    "customerSources.child.qrPlaceholder",
  ]);

  // A skill is a "quy trình" (Jaden, 17 Nov 2026). "Skill" stays only in
  // KakaoTalk's own setup steps, where Open Builder names its webhook a skill.
  const kakaoSkill = /^accounts\.(kakao|details\.statuses\.failing\.kakao)\./;

  it("calls a skill quy trình", () => {
    const offenders = leaves(vi)
      .filter(
        ([key, value]) =>
          !kakaoSkill.test(key) && /\bskills?\b|kỹ năng/i.test(value),
      )
      .map(([key]) => key);

    expect(offenders).toEqual([]);
  });

  it("calls a tag nhãn, not thẻ or tag", () => {
    const offenders = leaves(vi)
      .filter(
        ([key, value]) =>
          !notTags.has(key) &&
          /thẻ|\btags?\b/i.test(value.replace(/\{\{\w+\}\}/g, "")),
      )
      .map(([key]) => key);

    expect(offenders).toEqual([]);
  });
});
