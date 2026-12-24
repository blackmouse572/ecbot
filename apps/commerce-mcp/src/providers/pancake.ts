import * as z from "zod";
import { requestJson, ShopError } from "../http";
import type {
  Customer,
  Order,
  Product,
  Provider,
  Shop,
  StockLevel,
} from "../shop";
import { fold, join } from "../text";

// Pancake POS Open API at https://pos.pages.fm/api/v1, with the shop's API
// key as ?api_key. Shop paths sit under /shops/<shopId>/; the address book
// (geo/) does not. Endpoints and fields as nguyennguyenit/pancake-pos-mcp
// (MIT) verified them on a live shop.

type Row = Record<string, any>;

const BASE = "https://pos.pages.fm/api/v1";

// Order status codes from the Pancake POS docs, for rows without status_name.
const STATUS: Record<number, string> = {
  0: "Mới",
  1: "Đã xác nhận",
  2: "Đã gửi hàng",
  3: "Đã nhận",
  4: "Đang hoàn",
  5: "Đã hoàn",
  6: "Đã huỷ",
  8: "Đang đóng hàng",
  9: "Chờ chuyển hàng",
  11: "Chờ hàng",
  12: "Chờ in",
  13: "Đã in",
  15: "Hoàn một phần",
  16: "Đã thu tiền",
  17: "Chờ xác nhận",
  20: "Đã đặt hàng",
};

export const pancake: Provider = {
  id: "pancake",
  name: "Pancake POS",
  help: "Trong Pancake POS, vào Cấu hình > Ứng dụng > API KEY và tạo một khoá. Mã cửa hàng (Shop ID) nằm trên địa chỉ trang, ngay sau pos.pancake.vn/shop/.",
  fields: [
    {
      name: "shopId",
      label: "Mã cửa hàng (Shop ID)",
      placeholder: "123456789",
    },
    { name: "apiKey", label: "API Key", secret: true },
  ],
  orderKind: 'an order in status "Mới" (new)',
  addressSchema: z.object({
    line: z.string().min(1).describe("House number and street."),
    provinceId: z
      .string()
      .min(1)
      .describe("Province id from pancake_lookup_address."),
    communeId: z
      .string()
      .min(1)
      .describe(
        "Ward or commune id from pancake_lookup_address with the provinceId.",
      ),
  }),
  extraTools: [
    {
      name: "lookup_address",
      title: "Look up Pancake address ids",
      description:
        "Pancake needs province and ward ids for a delivery address. Call with no provinceId for the list of provinces, then with the province's id for its wards and communes. Uses the address units in force since 1 July 2025 (no districts).",
      inputSchema: z.object({
        provinceId: z.string().optional(),
        search: z
          .string()
          .optional()
          .describe(
            "Keep only names containing this, such as Hà Nội or Bến Thành.",
          ),
      }),
      run: (shop, args) =>
        (shop as PancakeShop).lookupAddress(
          args.provinceId as string | undefined,
          args.search as string | undefined,
        ),
    },
  ],
  connect: (credentials) => new PancakeShop(credentials),
};

class PancakeShop implements Shop {
  private readonly shopId: string;
  private readonly apiKey: string;

  constructor(c: Record<string, string>) {
    this.shopId = (c.shopId ?? "").trim();
    this.apiKey = (c.apiKey ?? "").trim();
    if (!/^\d+$/.test(this.shopId)) {
      throw new ShopError("The Pancake shop id is a number.");
    }
  }

  private async call<T = Row>(
    path: string,
    query: Record<string, string> = {},
    init: RequestInit = {},
  ): Promise<T> {
    const shopPath = path.startsWith("geo/")
      ? path
      : `shops/${this.shopId}/${path}`;
    const url = new URL(`${BASE}/${shopPath}`);
    url.searchParams.set("api_key", this.apiKey);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const body = await requestJson<Row>(url.toString(), {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    // Pancake answers some failures with HTTP 200 and success: false; a bad
    // key is error_code 105.
    if (body?.success === false) {
      const message =
        body.error?.message ?? body.message ?? "Pancake refused the request.";
      const badKey = body.error_code === 105 || body.error?.code === 105;
      throw new ShopError(String(message), badKey ? 403 : undefined);
    }
    return body as T;
  }

  async ping() {
    await this.call("warehouses");
  }

  async searchProducts(query: string, limit: number) {
    const { data } = await this.call("products", {
      search: query,
      page_size: String(limit),
    });
    return (data as Row[]).map(toProduct);
  }

  async getProduct(productId: string) {
    const { data } = await this.call(`products/${seg(productId)}`);
    return toProduct(data);
  }

  async checkStock(productId: string) {
    const { data } = await this.call(`products/${seg(productId)}`);
    const names = new Map(
      (await this.listBranches()).map((b) => [b.id, b.name]),
    );
    const levels: StockLevel[] = [];
    for (const v of (data.variations ?? []) as Row[]) {
      for (const w of (v.variations_warehouses ?? []) as Row[]) {
        const branchId = String(w.warehouse_id);
        levels.push({
          variantId: String(v.id),
          variantName: variationName(v),
          branchId,
          branchName: names.get(branchId),
          available: Number(w.actual_remain_quantity ?? w.remain_quantity ?? 0),
        });
      }
    }
    return levels;
  }

  async listBranches() {
    const { data } = await this.call("warehouses");
    return (data as Row[]).map((w) => ({
      id: String(w.id),
      name: String(w.name ?? ""),
      address: w.full_address || w.address || undefined,
    }));
  }

  async findCustomers(query: string) {
    const { data } = await this.call("customers", {
      search: query,
      page_size: "10",
    });
    return (data as Row[]).map(toCustomer);
  }

  async findOrders(query: string) {
    const { data } = await this.call("orders", {
      search: query.replace(/^#/, ""),
      page_size: "10",
    });
    return (data as Row[]).map(toOrder);
  }

  async createCustomer(c: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
  }) {
    const { data } = await this.call(
      "customers",
      {},
      {
        method: "POST",
        body: JSON.stringify({
          customer: {
            name: c.name,
            phone_numbers: [c.phone],
            emails: c.email ? [c.email] : undefined,
            address: c.address,
          },
        }),
      },
    );
    return toCustomer(data);
  }

  async createOrder(o: Parameters<Shop["createOrder"]>[0]) {
    // An order needs a warehouse; the shop's first one is its default.
    const warehouseId = o.branchId ?? (await this.listBranches())[0]?.id;
    if (!warehouseId) throw new ShopError("The Pancake shop has no warehouse.");
    const a = o.address ?? {};
    const { data } = await this.call(
      "orders",
      {},
      {
        method: "POST",
        body: JSON.stringify({
          bill_full_name: o.customerName,
          bill_phone_number: o.phone,
          customer_id: o.customerId,
          warehouse_id: warehouseId,
          items: o.items.map((i) => ({
            product_id: i.productId,
            variation_id: i.variantId,
            quantity: i.quantity,
          })),
          shipping_address: {
            full_name: o.customerName,
            phone_number: o.phone,
            address: a.line,
            new_province_id: a.provinceId,
            new_commune_id: a.communeId,
          },
          note: o.note,
        }),
      },
    );
    return toOrder(data);
  }

  async lookupAddress(provinceId?: string, search?: string) {
    const { data } = provinceId
      ? await this.call("geo/communes", { province_id: provinceId })
      : await this.call("geo/provinces");
    const wanted = search ? fold(search) : "";
    return (data as Row[])
      .map((r) => ({
        // Old-format rows carry the post-reform id as new_id.
        id: String(r.new_id ?? r.id),
        name: String(r.name ?? ""),
      }))
      .filter((r) => !wanted || fold(r.name).includes(wanted));
  }
}

function toProduct(p: Row): Product {
  return {
    id: String(p.id),
    name: String(p.name ?? ""),
    variants: ((p.variations ?? []) as Row[]).map((v) => ({
      id: String(v.id),
      name: variationName(v),
      sku: v.display_id || v.barcode || undefined,
      price: Number(v.retail_price ?? 0),
      available:
        v.remain_quantity == null ? undefined : Number(v.remain_quantity),
    })),
  };
}

// A variation's name is its attribute values, such as "Đỏ / XL".
function variationName(v: Row): string {
  const values = ((v.fields ?? []) as Row[])
    .map((f) => f.value)
    .filter(Boolean);
  return values.join(" / ") || String(v.name ?? v.display_id ?? "");
}

function toCustomer(c: Row): Customer {
  return {
    id: String(c.id),
    name: String(c.name ?? ""),
    phone: c.phone_numbers?.[0] ?? undefined,
    email: c.emails?.[0] ?? undefined,
    address:
      c.shop_customer_addresses?.[0]?.full_address ?? c.address ?? undefined,
  };
}

function toOrder(o: Row): Order {
  return {
    id: String(o.id),
    code: String(o.system_id ?? o.display_id ?? o.id),
    status: String(o.status_name ?? STATUS[o.status] ?? o.status ?? ""),
    total: Number(o.total_price_after_sub_discount ?? o.total_price ?? 0),
    createdAt: o.inserted_at ?? undefined,
    customerName: o.bill_full_name ?? undefined,
    phone: o.bill_phone_number ?? undefined,
    items: ((o.items ?? []) as Row[]).map((i) => ({
      name:
        join(
          [i.variation_info?.name, variationName(i.variation_info ?? {})],
          " - ",
        ) ?? "",
      quantity: Number(i.quantity ?? 0),
      price: Number(i.retail_price ?? i.variation_info?.retail_price ?? 0),
    })),
  };
}

/** Pancake ids are numbers or uuids; keep them to one path segment. */
function seg(value: string): string {
  if (!/^[\w-]+$/.test(value))
    throw new ShopError(`"${value}" is not a Pancake id.`);
  return value;
}
