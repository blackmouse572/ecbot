import { describe, expect, it } from "vitest";
import { KB_LINK_ERRORS } from "../constants";
import {
  isSharedFileUrl,
  linkReasonKey,
  nextLinkUpdate,
  providerFromUrl,
  readLinkSource,
} from "./link-source";

const SHEET = "https://docs.google.com/spreadsheets/d/1AbCdEfGhIj/edit#gid=0";

describe("isSharedFileUrl", () => {
  it("knows Google Sheets, Docs and Slides links", () => {
    expect(isSharedFileUrl(SHEET)).toBe(true);
    expect(
      isSharedFileUrl("https://docs.google.com/document/d/1AbCdEfGhIj/edit"),
    ).toBe(true);
    expect(
      isSharedFileUrl(" https://docs.google.com/presentation/d/1AbCdEfGhIj "),
    ).toBe(true);
  });

  it("leaves ordinary web pages to the website reader", () => {
    expect(isSharedFileUrl("https://shop.example.com/menu")).toBe(false);
    expect(isSharedFileUrl("https://docs.google.com/forms/d/1AbCdEfGhIj")).toBe(
      false,
    );
    expect(isSharedFileUrl(undefined)).toBe(false);
  });
});

describe("readLinkSource", () => {
  it("reads what the API stored on a shared file's item", () => {
    expect(
      readLinkSource({
        link: {
          provider: "google_sheets",
          title: "Bảng giá",
          parts: [{ name: "Áo", rows: 120 }],
          rows: 120,
          words: 900,
        },
        linkCheckedAt: "2026-12-28T06:40:00.000Z",
        linkError: KB_LINK_ERRORS.notShared,
        linkPaused: true,
      }),
    ).toEqual({
      provider: "google_sheets",
      title: "Bảng giá",
      parts: [{ name: "Áo", rows: 120 }],
      rows: 120,
      words: 900,
      checkedAt: "2026-12-28T06:40:00.000Z",
      error: KB_LINK_ERRORS.notShared,
      paused: true,
    });
  });

  it("is undefined for a website or an unknown provider", () => {
    expect(readLinkSource({ pageTitle: "Menu" })).toBeUndefined();
    expect(readLinkSource({ link: { provider: "dropbox" } })).toBeUndefined();
    expect(readLinkSource(undefined)).toBeUndefined();
  });
});

describe("linkReasonKey", () => {
  it("names a known failure in a few words", () => {
    expect(linkReasonKey(KB_LINK_ERRORS.notShared)).toBe(
      "knowledge_item.link.reason.notShared",
    );
    expect(linkReasonKey(KB_LINK_ERRORS.tooManyRows)).toBe(
      "knowledge_item.link.reason.tooManyRows",
    );
    expect(linkReasonKey(KB_LINK_ERRORS.storageFull)).toBe(
      "knowledge_item.link.reason.storageFull",
    );
    expect(linkReasonKey("socket hang up")).toBe(
      "knowledge_item.link.reason.unreadable",
    );
  });
});

describe("nextLinkUpdate", () => {
  it("is a week after the last check", () => {
    expect(nextLinkUpdate("2026-12-28T06:40:00.000Z")?.toISOString()).toBe(
      "2027-01-04T06:40:00.000Z",
    );
    expect(nextLinkUpdate(undefined)).toBeUndefined();
  });
});

describe("providerFromUrl", () => {
  it("reads the app from the link", () => {
    expect(providerFromUrl(SHEET)).toBe("google_sheets");
    expect(
      providerFromUrl("https://docs.google.com/presentation/d/1AbCdEfGhIj"),
    ).toBe("google_slides");
    expect(providerFromUrl("https://example.com")).toBeUndefined();
  });

  it("knows Airtable shared views", () => {
    expect(
      providerFromUrl(
        "https://airtable.com/appl4CwxGoKNDk2ek/shrBMFY4CSpSRGmAs/tblujOarxTX3dVl77",
      ),
    ).toBe("airtable");
    expect(providerFromUrl("https://airtable.com/shrBMFY4CSpSRGmAs")).toBe(
      "airtable",
    );
    expect(
      providerFromUrl(
        "https://airtable.com/appl4CwxGoKNDk2ek/tblujOarxTX3dVl77",
      ),
    ).toBeUndefined();
  });

  it("knows OneDrive Word and Excel links by their letter", () => {
    expect(
      providerFromUrl("https://1drv.ms/w/c/a1b2c3d4e5f60718/IQBMenu?e=abc"),
    ).toBe("onedrive_word");
    expect(
      providerFromUrl("https://onedrive.live.com/:x:/g/personal/A1B2/IQBP?e=1"),
    ).toBe("onedrive_excel");
    expect(
      providerFromUrl("https://1drv.ms/p/c/a1b2/IQBSlides"),
    ).toBeUndefined();
    expect(
      providerFromUrl("https://1drv.ms/f/c/a1b2/IgBFolder"),
    ).toBeUndefined();
  });

  it("knows published Notion pages, not look-alike hosts", () => {
    expect(
      providerFromUrl(
        "https://lumi.notion.site/Menu-Lumi-11111111111141118111111111111111",
      ),
    ).toBe("notion");
    expect(
      isSharedFileUrl(
        "https://www.notion.so/lumi/11111111-1111-4111-8111-111111111111?v=1",
      ),
    ).toBe(true);
    expect(isSharedFileUrl("https://www.notion.so/lumi")).toBe(false);
    expect(
      providerFromUrl(
        "https://notion.site.evil.com/11111111111141118111111111111111",
      ),
    ).toBeUndefined();
  });
});
