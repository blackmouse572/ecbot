import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { keepRowKey, patchQueries, rowKey } from "./optimistic";

describe("patchQueries", () => {
  it("changes every matching query and puts the old data back", async () => {
    const qc = new QueryClient();
    qc.setQueryData(["customer", "detail", "c1", { query: undefined }], {
      name: "Lan",
    });

    const rollback = await patchQueries<{ name: string }>(
      qc,
      ["customer", "detail", "c1"],
      (old) => ({ ...old, name: "Lan Trần" }),
    );
    expect(
      qc.getQueryData(["customer", "detail", "c1", { query: undefined }]),
    ).toEqual({ name: "Lan Trần" });

    rollback();
    expect(
      qc.getQueryData(["customer", "detail", "c1", { query: undefined }]),
    ).toEqual({ name: "Lan" });
  });

  it("leaves queries that were never loaded alone", async () => {
    const qc = new QueryClient();
    await patchQueries<string[]>(qc, ["x"], (old) => [...old, "a"]);
    expect(qc.getQueryData(["x"])).toBeUndefined();
  });
});

describe("rowKey", () => {
  it("keeps the temporary key once the server id arrives", () => {
    keepRowKey("f-1", "tmp-1");
    expect(rowKey("f-1")).toBe("tmp-1");
    expect(rowKey("f-2")).toBe("f-2");
  });
});
