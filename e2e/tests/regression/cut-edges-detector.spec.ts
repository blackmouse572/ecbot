// e2e/tests/regression/cut-edges-detector.spec.ts
// The cut-edge check on small pages of plain HTML, so it needs no app.
import { test, expect, type Page } from "@playwright/test";
import { findCutEdges } from "../../helpers/cut-edges";

const RING = "box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.1);";
const CARD = `border-radius: 8px; background: #fff; ${RING} width: 320px;`;

const show = (page: Page, body: string) =>
  page.setContent(
    `<body style="margin: 0; padding: 24px; background: #f4f4f5; font: 14px sans-serif">${body}</body>`,
  );

test.describe("cut-edge check", () => {
  test("finds a square background over a card's rounded corner", async ({
    page,
  }) => {
    await show(
      page,
      `<div style="${CARD}">
        <p style="padding: 12px; margin: 0">Thành viên</p>
        <ul style="background: #fafafa; margin: 0; padding: 12px">
          <li style="background: #fff; ${RING}">Lan</li>
        </ul>
      </div>`,
    );

    const found = await findCutEdges(page);

    expect(found).toHaveLength(2);
    expect(found.map((f) => f.kind)).toEqual(["corner", "corner"]);
    expect(found[0].detail).toMatch(/bottom-left/);
    expect(found[1].detail).toMatch(/bottom-right/);
  });

  test("passes a list clipped to the card's corners", async ({ page }) => {
    await show(
      page,
      `<div style="${CARD}">
        <p style="padding: 12px; margin: 0">Thành viên</p>
        <div style="overflow: hidden; border-bottom-left-radius: inherit; border-bottom-right-radius: inherit">
          <ul style="background: #fafafa; margin: 0; padding: 12px">
            <li style="background: #fff; ${RING}">Lan</li>
          </ul>
        </div>
      </div>`,
    );

    expect(await findCutEdges(page)).toEqual([]);
  });

  test("finds a ring cut by a parent that hides overflow", async ({ page }) => {
    await show(
      page,
      `<div style="overflow: hidden; width: 200px">
        <a style="display: block; padding: 4px 8px; border-radius: 6px; ${RING}">Công cụ</a>
      </div>`,
    );

    const found = await findCutEdges(page);

    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: "clipped" });
    expect(found[0].element).toMatch(/Công cụ/);
    expect(found[0].detail).toBe("left 1px, top 1px, right 1px, bottom 1px");
  });

  test("passes a ring with room inside the clip", async ({ page }) => {
    await show(
      page,
      `<div style="overflow: hidden; width: 200px; padding: 2px">
        <a style="display: block; padding: 4px 8px; border-radius: 6px; ${RING}">Công cụ</a>
      </div>`,
    );

    expect(await findCutEdges(page)).toEqual([]);
  });

  test("ignores what a row scrolls out of view, not what it cuts across", async ({
    page,
  }) => {
    const tabs = (row: string) =>
      Array.from(
        { length: 12 },
        (_, i) =>
          `<button style="flex: none; border: 0; border-radius: 99px; padding: 4px 12px; background: #fff; ${RING}">${row}${i}</button>`,
      ).join("");
    await show(
      page,
      `<div style="overflow-x: auto; width: 240px">
        <div style="display: flex; gap: 8px; width: max-content; padding: 2px">${tabs("A")}</div>
      </div>
      <div style="overflow-x: auto; width: 240px; margin-top: 16px">
        <div style="display: flex; gap: 8px; width: max-content; padding: 0 2px">${tabs("B")}</div>
      </div>`,
    );

    const found = await findCutEdges(page);

    // Row A has room all round: its far tabs are only scrolled out of view.
    // Row B cuts every tab's top and bottom, which no scrolling shows.
    expect(found).toHaveLength(12);
    for (const f of found) {
      expect(f.element).toMatch(/"B\d+"/);
      expect(f.detail).toBe("top 1px, bottom 1px");
    }
  });

  test("leaves alone a clip marked as on purpose", async ({ page }) => {
    await show(
      page,
      `<div data-clips-edges style="overflow: hidden; border-top: 1px solid #e4e4e7; width: 300px">
        <div style="display: flex; flex-wrap: wrap; margin: -1px 0 0 -1px">
          <div style="flex: 1 1 140px; border-left: 1px solid #e4e4e7; border-top: 1px solid #e4e4e7; padding: 12px">Mới biết</div>
          <div style="flex: 1 1 140px; border-left: 1px solid #e4e4e7; border-top: 1px solid #e4e4e7; padding: 12px">Quan tâm</div>
        </div>
      </div>`,
    );

    expect(await findCutEdges(page)).toEqual([]);
  });

  test("leaves alone a docked part marked as meant", async ({ page }) => {
    await show(
      page,
      `<div style="${CARD} overflow: hidden">
        <p style="padding: 12px; margin: 0">Chat thử</p>
        <form data-clips-edges>
          <div style="${RING} padding: 12px">Nhập tin nhắn</div>
        </form>
      </div>`,
    );

    expect(await findCutEdges(page)).toEqual([]);
  });

  test("ignores clips a dialog sits outside of", async ({ page }) => {
    await show(
      page,
      `<div style="overflow: hidden; height: 100px">
        <div style="position: fixed; inset: 30px; background: #fff; border-radius: 12px; box-shadow: 0 0 0 1px rgba(0,0,0,.1), 0 16px 32px rgba(0,0,0,.2)">Tạo agent</div>
      </div>`,
    );
    // Dialog libraries hide the page's overflow while open.
    await page.evaluate(() => (document.body.style.overflow = "hidden"));

    expect(await findCutEdges(page)).toEqual([]);
  });
});
