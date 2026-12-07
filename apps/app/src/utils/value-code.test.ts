import { describe, expect, it } from "vitest";
import { valueCode } from "./value-code";

describe("valueCode", () => {
  it("pretty-prints objects as JSON", () => {
    expect(valueCode({ sdt: "0903" })).toEqual({
      code: '{\n  "sdt": "0903"\n}',
      lang: "json",
    });
  });

  it("pretty-prints JSON text", () => {
    expect(valueCode('[{"ok":true}]').lang).toBe("json");
    expect(valueCode('[{"ok":true}]').code).toContain('\n    "ok": true');
  });

  it("keeps other text and values as plain text", () => {
    expect(valueCode("Không tìm thấy đơn")).toEqual({
      code: "Không tìm thấy đơn",
      lang: "plaintext",
    });
    expect(valueCode(42)).toEqual({ code: "42", lang: "plaintext" });
    expect(valueCode(null)).toEqual({ code: "null", lang: "plaintext" });
  });
});
