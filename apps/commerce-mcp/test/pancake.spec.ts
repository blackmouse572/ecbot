import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/client";
import { fakePlatform } from "./fake-platform";
import { bearerFor, call, connect } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

let client: Client;
beforeAll(async () => {
  client = await connect(
    "/pancake/mcp",
    await bearerFor("pancake", { shopId: "123", apiKey: "pk" }),
  );
});

const shop = "/api/v1/shops/123";
const product = {
  id: "p-1",
  name: "Giày chạy",
  variations: [
    {
      id: "v-1",
      display_id: "GC-42",
      retail_price: 890000,
      remain_quantity: 5,
      fields: [{ name: "Size", value: "42" }],
      variations_warehouses: [
        { warehouse_id: "w-1", remain_quantity: 5, actual_remain_quantity: 4 },
      ],
    },
  ],
};
const warehouses = {
  data: [
    { id: "w-1", name: "Kho chính", full_address: "1 Hai Bà Trưng, Hà Nội" },
  ],
};

describe("pancake", () => {
  it("searches products with the key on the query string", async () => {
    const calls = fakePlatform({
      [`GET ${shop}/products`]: { success: true, data: [product] },
    });
    expect(
      await call(client, "pancake_search_products", { query: "giày" }),
    ).toEqual([
      {
        id: "p-1",
        name: "Giày chạy",
        variants: [
          { id: "v-1", name: "42", sku: "GC-42", price: 890000, available: 5 },
        ],
      },
    ]);
    expect(calls[0].url.origin).toBe("https://pos.pages.fm");
    expect(calls[0].url.searchParams.get("api_key")).toBe("pk");
    expect(calls[0].url.searchParams.get("search")).toBe("giày");
  });

  it("checks stock per warehouse, counting only what is not held", async () => {
    fakePlatform({
      [`GET ${shop}/products/p-1`]: { success: true, data: product },
      [`GET ${shop}/warehouses`]: warehouses,
    });
    expect(
      await call(client, "pancake_check_stock", { productId: "p-1" }),
    ).toEqual([
      {
        variantId: "v-1",
        variantName: "42",
        branchId: "w-1",
        branchName: "Kho chính",
        available: 4,
      },
    ]);
  });

  it("finds orders by code or phone with their status name", async () => {
    const calls = fakePlatform({
      [`GET ${shop}/orders`]: {
        data: [
          {
            id: 9001,
            system_id: 521,
            status: 1,
            bill_full_name: "Lê Minh",
            bill_phone_number: "0987654321",
            total_price: 1780000,
            inserted_at: "2026-12-21T02:00:00",
            items: [
              {
                quantity: 2,
                retail_price: 890000,
                variation_info: {
                  name: "Giày chạy",
                  fields: [{ value: "42" }],
                },
              },
            ],
          },
        ],
      },
    });
    expect(
      await call(client, "pancake_find_orders", { query: "#521" }),
    ).toEqual([
      {
        id: "9001",
        code: "521",
        status: "Đã xác nhận",
        total: 1780000,
        createdAt: "2026-12-21T02:00:00",
        customerName: "Lê Minh",
        phone: "0987654321",
        items: [{ name: "Giày chạy - 42", quantity: 2, price: 890000 }],
      },
    ]);
    expect(calls[0].url.searchParams.get("search")).toBe("521");
  });

  it("creates an order in the default warehouse with the new address ids", async () => {
    const calls = fakePlatform({
      [`GET ${shop}/warehouses`]: warehouses,
      [`POST ${shop}/orders`]: {
        success: true,
        data: { id: 9002, system_id: 522, status: 0 },
      },
    });
    const created = await call(client, "pancake_create_order", {
      customerName: "Lê Minh",
      phone: "0987654321",
      items: [{ productId: "p-1", variantId: "v-1", quantity: 1 }],
      address: {
        line: "5 Tràng Tiền",
        provinceId: "84_VN101",
        communeId: "84_VN10105",
      },
    });
    expect(calls[1].body).toEqual({
      bill_full_name: "Lê Minh",
      bill_phone_number: "0987654321",
      warehouse_id: "w-1",
      items: [{ product_id: "p-1", variation_id: "v-1", quantity: 1 }],
      shipping_address: {
        full_name: "Lê Minh",
        phone_number: "0987654321",
        address: "5 Tràng Tiền",
        new_province_id: "84_VN101",
        new_commune_id: "84_VN10105",
      },
    });
    expect(created).toMatchObject({ id: "9002", code: "522", status: "Mới" });
  });

  it("needs the address ids to create an order", async () => {
    fakePlatform({});
    await expect(
      call(client, "pancake_create_order", {
        customerName: "Lê Minh",
        phone: "0987654321",
        items: [{ productId: "p-1", variantId: "v-1", quantity: 1 }],
        address: { line: "5 Tràng Tiền" },
      }),
    ).rejects.toThrow(/provinceId/);
  });

  it("creates a customer with their phone", async () => {
    const calls = fakePlatform({
      [`POST ${shop}/customers`]: {
        data: { id: "c-1", name: "Lê Minh", phone_numbers: ["0987654321"] },
      },
    });
    expect(
      await call(client, "pancake_create_customer", {
        name: "Lê Minh",
        phone: "0987654321",
      }),
    ).toEqual({
      id: "c-1",
      name: "Lê Minh",
      phone: "0987654321",
    });
    expect(calls[0].body).toEqual({
      customer: { name: "Lê Minh", phone_numbers: ["0987654321"] },
    });
  });

  it("looks up provinces, then a province's wards, matching without accents", async () => {
    const calls = fakePlatform({
      "GET /api/v1/geo/provinces": {
        data: [
          { id: "84_VN101", name: "Hà Nội" },
          { id: "84_VN179", name: "Hồ Chí Minh" },
        ],
      },
      "GET /api/v1/geo/communes": {
        data: [
          { id: "84_VN10105", name: "Phường Hoàn Kiếm" },
          { id: "84_VN10106", name: "Phường Ba Đình" },
        ],
      },
    });
    expect(
      await call(client, "pancake_lookup_address", { search: "ha noi" }),
    ).toEqual([{ id: "84_VN101", name: "Hà Nội" }]);
    expect(
      await call(client, "pancake_lookup_address", {
        provinceId: "84_VN101",
        search: "ba dinh",
      }),
    ).toEqual([{ id: "84_VN10106", name: "Phường Ba Đình" }]);
    expect(calls[1].url.searchParams.get("province_id")).toBe("84_VN101");
    expect(calls[1].url.searchParams.get("api_key")).toBe("pk");
  });

  it("reads a success: false answer as a rejected key", async () => {
    fakePlatform({
      [`GET ${shop}/warehouses`]: {
        success: false,
        error_code: 105,
        message: "api_key không hợp lệ",
      },
    });
    await expect(call(client, "pancake_list_branches")).rejects.toThrow(
      "api_key không hợp lệ",
    );
  });
});
