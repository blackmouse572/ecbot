import { describe, expect, it } from "vitest";
import { buildTestArgs, fieldTestArgs, testFields } from "./test-args";

describe("buildTestArgs", () => {
  it("adds filled path variables over the JSON args, as numbers for number parameters", () => {
    const schema = {
      type: "object",
      properties: { id: { type: "integer" }, sku: { type: "string" } },
    };
    expect(
      buildTestArgs(
        '{"id": 9, "lang": "vi"}',
        { id: "1", sku: "007", shop: " " },
        schema,
      ),
    ).toEqual({ id: 1, sku: "007", lang: "vi" });
  });

  it("is null when the JSON is not an object", () => {
    expect(buildTestArgs("[1]", {})).toBeNull();
    expect(buildTestArgs("{", {})).toBeNull();
  });
});

describe("testFields", () => {
  it("lists each step-2 field, then URL variables the fields don't cover", () => {
    const rows = [
      { key: "code", type: "string", description: "Mã đơn", required: true },
      { key: "sdt", type: "string", description: "Số điện thoại" },
    ] as never;

    expect(
      testFields(rows, "https://api.lumi.vn/shops/{shop}/orders/{code}"),
    ).toEqual([
      { key: "code", type: "string", description: "Mã đơn", required: true },
      {
        key: "sdt",
        type: "string",
        description: "Số điện thoại",
        required: false,
      },
      { key: "shop", type: "string", description: "", required: true },
    ]);
  });

  // The address can't be called with "{code}" left in it.
  it("makes a step-2 field required when the URL uses it", () => {
    const rows = [
      { key: "code", type: "string", description: "Mã đơn" },
    ] as never;

    expect(testFields(rows, "https://api.lumi.vn/orders/{code}")).toEqual([
      { key: "code", type: "string", description: "Mã đơn", required: true },
    ]);
  });
});

describe("fieldTestArgs", () => {
  const fields = [
    { key: "code", type: "string", description: "", required: true },
    { key: "qty", type: "integer", description: "", required: false },
    { key: "gift", type: "boolean", description: "", required: false },
    { key: "tags", type: "array", description: "", required: false },
  ] as const;

  it("sends filled boxes typed by their field, and skips empty ones", () => {
    expect(
      fieldTestArgs([...fields], {
        code: " DH-1 ",
        qty: "2",
        gift: "true",
        tags: "a, b",
      }),
    ).toEqual({ code: "DH-1", qty: 2, gift: true, tags: ["a", "b"] });
    expect(fieldTestArgs([...fields], { code: "DH-1", qty: "" })).toEqual({
      code: "DH-1",
    });
  });

  it("keeps text that does not read as its type", () => {
    expect(fieldTestArgs([...fields], { qty: "hai" })).toEqual({ qty: "hai" });
  });
});
