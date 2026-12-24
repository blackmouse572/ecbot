import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/client";
import { fakePlatform } from "./fake-platform";
import { bearerFor, call, connect } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

let client: Client;
beforeAll(async () => {
  client = await connect(
    "/haravan/mcp",
    await bearerFor("haravan", { accessToken: "tok" }),
  );
});

const product = (id: number, title: string, sku = "") => ({
  id,
  title,
  variants: [
    {
      id: id * 10,
      title: "Mặc định",
      sku,
      price: 250000,
      inventory_quantity: 7,
    },
  ],
});
const order = {
  id: 81,
  name: "#1005",
  order_number: 1005,
  confirmed_status: "unconfirmed",
  financial_status: "pending",
  fulfillment_status: "notfulfilled",
  total_price: 250000,
  created_at: "2026-12-22T01:00:00Z",
  shipping_address: { name: "Phạm Hoa", phone: "0933333333" },
  line_items: [
    {
      title: "Nến thơm",
      variant_title: "Mặc định",
      quantity: 1,
      price: 250000,
    },
  ],
};

describe("haravan", () => {
  it("matches product names here, without accents, as Haravan can't filter by name", async () => {
    const calls = fakePlatform({
      "GET /com/products.json": {
        products: [
          product(1, "Nến thơm Oải hương"),
          product(2, "Ly sứ"),
          product(3, "Đèn", "NEN-03"),
        ],
      },
    });
    const found = await call(client, "haravan_search_products", {
      query: "nen",
    });
    expect(found.map((p: { id: string }) => p.id)).toEqual(["1", "3"]);
    expect(found[0]).toEqual({
      id: "1",
      name: "Nến thơm Oải hương",
      variants: [{ id: "10", name: "Mặc định", price: 250000, available: 7 }],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].headers.get("authorization")).toBe("Bearer tok");
  });

  it("checks stock per location", async () => {
    const calls = fakePlatform({
      "GET /com/products/1.json": { product: product(1, "Nến thơm") },
      "GET /com/locations.json": {
        locations: [{ id: 5, name: "Cửa hàng Q3" }],
      },
      "GET /com/inventories/locations.json": {
        inventories: [
          { variant_id: 10, location_id: 5, qty_available: 2, qty_onhand: 3 },
        ],
      },
    });
    expect(
      await call(client, "haravan_check_stock", { productId: "1" }),
    ).toEqual([
      {
        variantId: "10",
        variantName: "Mặc định",
        branchId: "5",
        branchName: "Cửa hàng Q3",
        available: 2,
      },
    ]);
    expect(calls.at(-1)!.url.searchParams.get("variant_id")).toBe("10");
  });

  it("finds an order by number among the newest", async () => {
    fakePlatform({ "GET /com/orders.json": { orders: [order] } });
    expect(
      await call(client, "haravan_find_orders", { query: "1005" }),
    ).toEqual([
      {
        id: "81",
        code: "#1005",
        status: "unconfirmed / pending / notfulfilled",
        total: 250000,
        createdAt: "2026-12-22T01:00:00Z",
        customerName: "Phạm Hoa",
        phone: "0933333333",
        items: [{ name: "Nến thơm - Mặc định", quantity: 1, price: 250000 }],
      },
    ]);
  });

  it("finds a phone's last order through the customer", async () => {
    const calls = fakePlatform({
      "GET /com/customers/search.json": {
        customers: [{ id: 9, last_order_id: 81 }],
      },
      "GET /com/orders/81.json": { order },
    });
    const found = await call(client, "haravan_find_orders", {
      query: "0933333333",
    });
    expect(found.map((o: { code: string }) => o.code)).toEqual(["#1005"]);
    expect(calls[0].url.searchParams.get("query")).toBe("0933333333");
  });

  it("creates an order with the address on both sides", async () => {
    const calls = fakePlatform({
      "POST /com/orders.json": { order: { ...order, id: 82, name: "#1006" } },
    });
    await call(client, "haravan_create_order", {
      customerName: "Phạm Thị Hoa",
      phone: "0933333333",
      items: [{ productId: "1", variantId: "10", quantity: 1 }],
      address: { line: "7 Võ Văn Tần, Xuân Hoà, Hồ Chí Minh" },
      branchId: "5",
    });
    const address = {
      first_name: "Hoa",
      last_name: "Phạm Thị",
      phone: "0933333333",
      address1: "7 Võ Văn Tần, Xuân Hoà, Hồ Chí Minh",
    };
    expect(calls[0].body).toEqual({
      order: {
        line_items: [{ variant_id: 10, quantity: 1 }],
        billing_address: address,
        shipping_address: address,
        location_id: 5,
      },
    });
  });
});
