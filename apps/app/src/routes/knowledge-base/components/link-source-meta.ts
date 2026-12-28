import type { TFunction } from "i18next";
import { KB_LINK_PROVIDERS, type KbLinkProvider } from "../constants";
import type { LinkPart } from "../utils/link-source";

/**
 * "Google Sheets · 3 trang tính, 214 dòng" for a sheet, "Google Docs · 1.240
 * chữ" for a document or slides, "Airtable · 214 dòng" for a shared view.
 */
export function linkSourceMeta(
  source: {
    provider: KbLinkProvider;
    parts?: LinkPart[];
    rows?: number;
    words?: number;
  },
  t: TFunction,
  language: string,
): string {
  const number = (value: number) => value.toLocaleString(language);
  const rows = t("knowledge_item.link.rows", {
    count: source.rows ?? 0,
    value: number(source.rows ?? 0),
  });
  const size =
    source.provider === "airtable"
      ? rows
      : source.provider === "google_sheets" ||
          source.provider === "onedrive_excel"
        ? t("knowledge_item.link.sheetSize", {
            tabs: t("knowledge_item.link.tabs", {
              count: source.parts?.length ?? 0,
              value: number(source.parts?.length ?? 0),
            }),
            rows,
          })
        : t("knowledge_item.link.words", {
            count: source.words ?? 0,
            value: number(source.words ?? 0),
          });
  return `${KB_LINK_PROVIDERS[source.provider].name} · ${size}`;
}
