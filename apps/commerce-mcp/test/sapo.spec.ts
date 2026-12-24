import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/client";
import { fakePlatform } from "./fake-platform";
import { bearerFor, call, connect } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

let client: Client;
beforeAll(async () => {
  client = await connect(
    "/sapo/mcp",
    await bearerFor("sapo", {
      store: "https://moc.mysapo.net/admin",
      apiKey: "key",
      apiSecret: "secret",
    }),
  );
});

const product = {
  id: 11,
  name: "Áo thun",
  variants: [
    {
      id: 21,
      inventory_item_id: 31,
      title: "Đỏ / M",
      sku: "AT-DM",
      price: 150000.0,
      inventory_quantity: 4,
    },
  ],
};
const order = {
  id: 41,
  name: "#1001",
  status: "open",
  financial_status: "pending",
  fulfillment_status: null,
  total_price: 300000,
  created_on: "2026-12-20T03:00:00Z",
  phone: "0901234567",
  shipping_address: { first_name: "An", last_name: "Nguyễn Văn" },
  line_items: [
    { title: "Áo thun", variant_title: "Đỏ / M", quantity: 2, price: 150000 },
  ],
};

describe("sapo", () => {
  it("searches products by title with the store's Basic auth", async () => {
    const calls = fakePlatform({
      "GET /admin/products.json": { products: [product] },
    });
    expect(
      await call(client, "sapo_search_products", { query: "áo", limit: 5 }),
    ).toEqual([
      {
        id: "11",
        name: "Áo thun",
        variants: [
          {
            id: "21",
            name: "Đỏ / M",
            sku: "AT-DM",
            price: 150000,
            available: 4,
          },
        ],
      },
    ]);
    expect(calls[0].url.host).toBe("moc.mysapo.net");
    expect(calls[0].url.searchParams.get("title")).toBe("áo");
    expect(calls[0].url.searchParams.get("limit")).toBe("5");
    expect(calls[0].headers.get("authorization")).toBe(
      `Basic ${btoa("key:secret")}`,
    );
  });

  it("checks stock per branch by the variant's inventory item", async () => {
    const calls = fakePlatform({
      "GET /admin/products/11.json": { product },
      "GET /admin/locations.json": {
        locations: [{ id: 51, name: "Kho Quận 1" }],
      },
      "GET /admin/inventory_levels.json": {
        inventory_levels: [
          {
            variant_id: 21,
            inventory_item_id: 31,
            location_id: 51,
            available: 3.0,
          },
        ],
      },
    });
    expect(await call(client, "sapo_check_stock", { productId: "11" })).toEqual(
      [
        {
          variantId: "21",
          variantName: "Đỏ / M",
          branchId: "51",
          branchName: "Kho Quận 1",
          available: 3,
        },
      ],
    );
    expect(calls.at(-1)!.url.searchParams.get("inventory_item_id")).toBe("31");
  });

  it("finds orders by phone, or by code without the #", async () => {
    const calls = fakePlatform({
      "GET /admin/orders.json": { orders: [order] },
    });
    expect(
      await call(client, "sapo_find_orders", { query: "0901 234 567" }),
    ).toEqual([
      {
        id: "41",
        code: "#1001",
        status: "open / pending",
        total: 300000,
        createdAt: "2026-12-20T03:00:00Z",
        customerName: "Nguyễn Văn An",
        phone: "0901234567",
        items: [{ name: "Áo thun - Đỏ / M", quantity: 2, price: 150000 }],
      },
    ]);
    expect(calls[0].url.searchParams.get("phone")).toBe("0901 234 567");
    await call(client, "sapo_find_orders", { query: "#1001" });
    expect(calls[1].url.searchParams.get("name")).toBe("1001");
  });

  it("finds customers", async () => {
    const calls = fakePlatform({
      "GET /admin/customers.json": {
        customers: [
          {
            id: 61,
            first_name: "An",
            last_name: "Nguyễn Văn",
            phone: "0901234567",
            addresses: [{ address1: "12 Lê Lợi", province: "Hồ Chí Minh" }],
          },
        ],
      },
    });
    expect(
      await call(client, "sapo_find_customers", { query: "0901234567" }),
    ).toEqual([
      {
        id: "61",
        name: "Nguyễn Văn An",
        phone: "0901234567",
        address: "12 Lê Lợi, Hồ Chí Minh",
      },
    ]);
    expect(calls[0].url.searchParams.get("query")).toBe("0901234567");
  });

  it("creates a customer with the given name last", async () => {
    const calls = fakePlatform({
      "POST /admin/customers.json": ({ body }: { body?: unknown }) => ({
        customer: { id: 62, ...(body as { customer: object }).customer },
      }),
    });
    const created = await call(client, "sapo_create_customer", {
      name: "Trần Thị Bình",
      phone: "0912345678",
    });
    expect(calls[0].body).toEqual({
      customer: {
        first_name: "Bình",
        last_name: "Trần Thị",
        phone: "0912345678",
      },
    });
    expect(created).toEqual({
      id: "62",
      name: "Trần Thị Bình",
      phone: "0912345678",
    });
  });

  it("creates a draft order, never a paid one", async () => {
    const calls = fakePlatform({
      "POST /admin/draft_orders.json": {
        draft_order: { ...order, id: 71, name: "#D12", status: "open" },
      },
    });
    const created = await call(client, "sapo_create_order", {
      customerName: "Nguyễn Văn An",
      phone: "0901234567",
      customerId: "61",
      items: [{ productId: "11", variantId: "21", quantity: 2 }],
      address: { line: "12 Lê Lợi, Bến Thành, Hồ Chí Minh" },
      note: "Giao giờ hành chính",
    });
    const address = {
      first_name: "An",
      last_name: "Nguyễn Văn",
      phone: "0901234567",
      address1: "12 Lê Lợi, Bến Thành, Hồ Chí Minh",
    };
    expect(calls[0].body).toEqual({
      draft_order: {
        line_items: [{ variant_id: 21, quantity: 2 }],
        customer: { id: 61 },
        phone: "0901234567",
        shipping_address: address,
        billing_address: address,
        note: "Giao giờ hành chính",
      },
    });
    expect(created).toMatchObject({ id: "71", code: "#D12", status: "draft" });
  });

  it("refuses an id that is not a Sapo id before calling Sapo", async () => {
    const calls = fakePlatform({});
    await expect(
      call(client, "sapo_get_product", { productId: "../store" }),
    ).rejects.toThrow('"../store" is not a Sapo id.');
    expect(calls).toHaveLength(0);
  });

  it("passes on Sapo's error", async () => {
    fakePlatform({
      "POST /admin/customers.json": Response.json(
        { errors: { phone: ["đã tồn tại"] } },
        { status: 422 },
      ),
    });
    await expect(
      call(client, "sapo_create_customer", { name: "An", phone: "0901234567" }),
    ).rejects.toThrow(
      "The sales platform returned HTTP 422. phone: đã tồn tại",
    );
  });
});
