// e2e/helpers/cut-edges.ts
// Finds edges that something cuts off on the page: a border, or a shadow drawn
// as a border (Medusa rings, card and button shadows), that
//   "clipped": an ancestor which hides overflow cuts, or
//   "corner": a child's square background paints over a rounded corner.
// DESIGN.md §5, "Cut edges", has the rule and the usual fixes.
import { expect, type Page } from "@playwright/test";

export type CutEdge = {
  kind: "clipped" | "corner";
  /** The element whose edge is cut, as tag.classes "first text". */
  element: string;
  /** The ancestor that clips it, or the child that paints over it. */
  by: string;
  /** "left 2px, top 2px" or "bottom-left corner, radius 8px". */
  detail: string;
};

/** Runs in the page, so it must not use anything from this module. */
function detect(): CutEdge[] {
  const desc = (el: Element) => {
    const cls = (el.getAttribute("class") ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .join(".");
    const text = ((el as HTMLElement).innerText ?? "")
      .trim()
      .split("\n")[0]
      .slice(0, 28);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${text ? ` "${text}"` : ""}`;
  };
  const px = (v: number) => `${Number(v.toFixed(1))}px`;
  const clear = (color: string) =>
    !color || color === "transparent" || /rgba\([^)]*,\s*0\)$/.test(color);
  const hasBorder = (cs: CSSStyleDeclaration) =>
    (["Top", "Right", "Bottom", "Left"] as const).some(
      (side) =>
        parseFloat(cs[`border${side}Width`]) > 0 &&
        cs[`border${side}Style`] !== "none" &&
        !clear(cs[`border${side}Color`]),
    );
  // How far the visible outer shadows reach past the box: their spread plus
  // offset (Medusa draws borders as 0 0 0 1px). Blur alone fades out.
  const shadowReach = (cs: CSSStyleDeclaration) => {
    let reach = -1;
    if (!cs.boxShadow || cs.boxShadow === "none") return reach;
    for (const part of cs.boxShadow.split(/,(?![^(]*\))/)) {
      if (part.includes("inset")) continue;
      if (clear(part.match(/rgba?\([^)]*\)/)?.[0] ?? "")) continue;
      const [x = 0, y = 0, , spread = 0] = (
        part.replace(/rgba?\([^)]*\)/g, "").match(/-?\d+(\.\d+)?px/g) ?? []
      ).map(parseFloat);
      reach = Math.max(reach, spread + Math.max(Math.abs(x), Math.abs(y)));
    }
    return reach;
  };
  // Whether `a` is the containing block of a fixed or absolute box.
  const holdsFixed = (as: CSSStyleDeclaration) =>
    as.transform !== "none" ||
    as.filter !== "none" ||
    as.perspective !== "none" ||
    /paint|layout|strict|content/.test(as.contain);
  const scrolls = (overflow: string, size: number, client: number) =>
    overflow !== "visible" && size > client + 1;

  const found: CutEdge[] = [];
  for (const el of document.querySelectorAll("body *")) {
    if (
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    const cs = getComputedStyle(el);
    const reach = shadowReach(cs);
    if (!hasBorder(cs) && reach < 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    const out = Math.max(reach, 0);

    // 1. Cut by an ancestor that clips. A fixed or absolute box is clipped
    // only from its containing block up; the screen edge never counts.
    let position = cs.position;
    let scrolledX = false;
    let scrolledY = false;
    for (
      let a = el.parentElement;
      a && a !== document.body && a !== document.documentElement;
      a = a.parentElement
    ) {
      const as = getComputedStyle(a);
      if (position === "fixed" && !holdsFixed(as)) continue;
      if (
        position === "absolute" &&
        as.position === "static" &&
        !holdsFixed(as)
      )
        continue;
      position = as.position;
      if (as.overflowX === "visible" && as.overflowY === "visible") continue;
      // A cut meant on purpose: data-clips-edges on the clipper (a divider
      // grid) or on a part of it the cut box sits in (a docked composer).
      const meant = el.closest("[data-clips-edges]");
      if (meant && a.contains(meant)) break;

      // Inside its padding box, or along an axis that scrolls, inside the
      // whole scrolled content: an edge past that is never seen.
      const ar = a.getBoundingClientRect();
      const left = ar.left + parseFloat(as.borderLeftWidth);
      const top = ar.top + parseFloat(as.borderTopWidth);
      const sx = scrolls(as.overflowX, a.scrollWidth, a.clientWidth);
      const sy = scrolls(as.overflowY, a.scrollHeight, a.clientHeight);
      const box = {
        left: sx ? left - a.scrollLeft : left,
        right: sx
          ? left - a.scrollLeft + a.scrollWidth
          : ar.right - parseFloat(as.borderRightWidth),
        top: sy ? top - a.scrollTop : top,
        bottom: sy
          ? top - a.scrollTop + a.scrollHeight
          : ar.bottom - parseFloat(as.borderBottomWidth),
      };
      // Past a scroller, its axis belongs to it: outer clips see it moved.
      const cut: [string, number][] = [
        ["left", scrolledX ? 0 : box.left - (r.left - out)],
        ["top", scrolledY ? 0 : box.top - (r.top - out)],
        ["right", scrolledX ? 0 : r.right + out - box.right],
        ["bottom", scrolledY ? 0 : r.bottom + out - box.bottom],
      ];
      scrolledX ||= sx;
      scrolledY ||= sy;
      // Past 24px it is content cut on purpose (a fold, a truncated list).
      const sides = cut.filter(([, v]) => v > 0.5 && v < 24);
      if (sides.length) {
        found.push({
          kind: "clipped",
          element: desc(el),
          by: desc(a),
          detail: sides.map(([side, v]) => `${side} ${px(v)}`).join(", "),
        });
        break;
      }
    }

    // 2. A child's background over a rounded corner. Just outside the curve
    // the element itself is not hit, so whatever is hit there paints over it.
    const corners = [
      ["top-left", r.left, r.top, 1, 1, cs.borderTopLeftRadius],
      ["top-right", r.right, r.top, -1, 1, cs.borderTopRightRadius],
      ["bottom-left", r.left, r.bottom, 1, -1, cs.borderBottomLeftRadius],
      ["bottom-right", r.right, r.bottom, -1, -1, cs.borderBottomRightRadius],
    ] as const;
    for (const [name, cx, cy, dx, dy, radius] of corners) {
      const R = parseFloat(radius);
      if (!(R >= 4)) continue;
      const k = Math.max(1, R * 0.12);
      const x = cx + dx * k;
      const y = cy + dy * k;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document
        .elementsFromPoint(x, y)
        .find(
          (h) =>
            h !== el &&
            el.contains(h) &&
            !clear(getComputedStyle(h).backgroundColor),
        );
      if (hit)
        found.push({
          kind: "corner",
          element: desc(el),
          by: desc(hit),
          detail: `${name} corner, radius ${px(R)}`,
        });
    }
  }
  return found;
}

/**
 * Every cut edge on the page. Steps the page's main scroller down a screen at
 * a time, so corners below the fold are checked too.
 */
export async function findCutEdges(page: Page): Promise<CutEdge[]> {
  const found = new Map<string, CutEdge>();
  const add = (edges: CutEdge[]) => {
    for (const e of edges) found.set(JSON.stringify(e), e);
  };
  add(await page.evaluate(detect));

  const screens = await page.evaluate(() => {
    let main: Element | null = null;
    for (const el of document.querySelectorAll("body *")) {
      const { overflowY } = getComputedStyle(el);
      if (!/auto|scroll/.test(overflowY) || el.scrollHeight <= el.clientHeight)
        continue;
      if (
        !main ||
        el.clientHeight * el.clientWidth > main.clientHeight * main.clientWidth
      )
        main = el;
    }
    document
      .querySelector("[data-cut-edges-scroller]")
      ?.removeAttribute("data-cut-edges-scroller");
    main?.setAttribute("data-cut-edges-scroller", "");
    return main
      ? Math.ceil((main.scrollHeight - main.clientHeight) / main.clientHeight)
      : 0;
  });
  for (let i = 1; i <= Math.min(screens, 6); i++) {
    await page.evaluate((i) => {
      const main = document.querySelector("[data-cut-edges-scroller]");
      main?.scrollTo({ top: main.clientHeight * i, behavior: "instant" });
    }, i);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    add(await page.evaluate(detect));
  }
  if (screens)
    await page.evaluate(() =>
      document
        .querySelector("[data-cut-edges-scroller]")
        ?.scrollTo({ top: 0, behavior: "instant" }),
    );
  return [...found.values()];
}

/**
 * Waits for the page to settle, then reports every cut edge on it. The check
 * is soft, so a walk over many pages lists them all before failing.
 */
export async function expectNoCutEdges(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  // Let entry motion end (looping ones never do), for at most 2 seconds.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter(
            (a) =>
              a.playState === "running" &&
              a.effect?.getComputedTiming().iterations !== Infinity,
          )
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]),
  );
  const lines = (await findCutEdges(page)).map(
    (e) => `${e.kind}: ${e.element}  by  ${e.by}  (${e.detail})`,
  );
  expect
    .soft(lines, `Cut edges on ${new URL(page.url()).pathname}`)
    .toEqual([]);
}
