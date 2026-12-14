import { readdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ROUTES } from "@/routes/constants";
import { CHANGELOG } from "./constants";
import { parseEntry } from "./parse-entry";

const file = `---
date: 2026-12-14
kind: new
route: dashboard
---

## vi

### Việc cần bạn xử lý

Khách đang chờ bạn.
Gom ở đầu trang.

[Mở Tổng quan]

## en

### Things that need you

Customers waiting for you.

[Open Overview]
`;

describe("parseEntry", () => {
  it("reads the front matter and both languages", () => {
    expect(parseEntry("2026-12-14-needs-attention", file)).toEqual({
      id: "2026-12-14-needs-attention",
      date: "2026-12-14",
      kind: "new",
      route: "dashboard",
      text: {
        vi: {
          title: "Việc cần bạn xử lý",
          body: "Khách đang chờ bạn.\nGom ở đầu trang.",
          link: "Mở Tổng quan",
        },
        en: {
          title: "Things that need you",
          body: "Customers waiting for you.",
          link: "Open Overview",
        },
      },
    });
  });

  it("accepts a fix", () => {
    expect(parseEntry("x", file.replace("kind: new", "kind: fixed")).kind).toBe(
      "fixed",
    );
  });

  it("refuses a file without both languages", () => {
    expect(() => parseEntry("x", file.slice(0, file.indexOf("## en")))).toThrow(
      /x: missing ## en/,
    );
  });
});

describe("changelog entries", () => {
  const routes: string[] = Object.values(ROUTES);

  it.each(CHANGELOG.map((entry) => [entry.id, entry]))(
    "%s is complete and follows the copy rules",
    (_, entry) => {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(["new", "improved", "fixed"]).toContain(entry.kind);
      if (entry.route) {
        expect(routes).toContain(entry.route);
        expect(entry.text.vi.link && entry.text.en.link).toBeTruthy();
      }
      const all = [entry.text.vi, entry.text.en]
        .flatMap((text) => [text.title, text.body, text.link ?? ""])
        .join("\n");
      expect(all).not.toMatch(/—/);
      expect(`${entry.text.vi.title}\n${entry.text.vi.body}`).not.toMatch(
        /\b(chatbot|trợ lý)/i,
      );
    },
  );

  it("names every cover after an entry and keeps it small", () => {
    const dir = `${dirname(fileURLToPath(import.meta.url))}/entries/`;
    const ids = new Set(CHANGELOG.map((entry) => entry.id));
    for (const file of readdirSync(dir).filter((f) => !f.endsWith(".md"))) {
      expect(file).toMatch(/\.(webp|png|jpg)$/);
      expect(ids).toContain(file.replace(/\.\w+$/, ""));
      expect(statSync(`${dir}${file}`).size).toBeLessThanOrEqual(300_000);
    }
  });

  it("lists the newest first", () => {
    const dates = CHANGELOG.map((entry) => entry.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});
