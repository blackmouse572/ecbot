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
import { fold, isPhone, join, splitName } from "../text";

// Haravan Omni API at https://apis.haravan.com/com, with a private app's
// access token as a Bearer. Endpoints as docs.haravan.com and
// pluginmd/Haravan-MCP (Apache-2.0) use them.

type Row = Record<string, any>;

const BASE = "https://apis.haravan.com/com";
// Haravan's product list has no name filter, so search reads this many of
// the newest products and matches names here.
const SEARCH_PAGES = 2;
const PAGE = 250;
// Nor can orders be filtered by number: find_orders scans the newest ones.
const ORDER_PAGES = 4;

export const haravan: Provider = {
  id: "haravan",
  name: "Haravan",
  help: "Trong trang quản trị Haravan, vào Ứng dụng > Ứng dụng riêng, tạo một ứng dụng có quyền đọc sản phẩm, kho, khách hàng, đơn hàng và quyền ghi khách hàng, đơn hàng. Dán Access Token của ứng dụng đó vào đây.",
  fields: [{ name: "accessToken", label: "Access Token", secret: true }],
  orderKind: "an unconfirmed order",
  addressSchema: z
    .object({
      line: z
        .string()
        .min(1)
        .describe(
          "Full delivery address: house number, street, ward, province.",
        ),
    })
    .optional(),
  connect: (credentials) => new HaravanShop(credentials),
};

class HaravanShop implements Shop {
  private readonly token: string;

  constructor(c: Record<string, string>) {
    this.token = (c.accessToken ?? "").trim();
  }

  private call<T = Row>(path: string, init: RequestInit = {}) {
    return requestJson<T>(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  }

  async ping() {
    await this.call("/shop.json");
  }

  async searchProducts(query: string, limit: number) {
    const wanted = fold(query);
    const found: Product[] = [];
    for (let page = 1; page <= SEARCH_PAGES && found.length < limit; page++) {
      const { products } = await this.call(
        `/products.json?limit=${PAGE}&page=${page}&fields=id,title,variants`,
      );
      for (const p of products as Row[]) {
        const skus = ((p.variants ?? []) as Row[]).map((v) => v.sku ?? "");
        if (
          [p.title, ...skus].some((t) => fold(String(t ?? "")).includes(wanted))
        ) {
          found.push(toProduct(p));
        }
      }
      if ((products as Row[]).length < PAGE) break;
    }
    return found.slice(0, limit);
  }

  async getProduct(productId: string) {
    const { product } = await this.call(`/products/${id(productId)}.json`);
    return toProduct(product);
  }

  async checkStock(productId: string) {
    const product = await this.getProduct(productId);
    const names = new Map(
      (await this.listBranches()).map((b) => [b.id, b.name]),
    );
    const levels: StockLevel[] = [];
    for (const variant of product.variants) {
      const body = await this.call(
        `/inventories/locations.json?variant_id=${id(variant.id)}`,
      );
      const rows = (body.inventories ??
        body.locations ??
        body.data ??
        []) as Row[];
      for (const r of rows) {
        const branchId = String(r.location_id);
        levels.push({
          variantId: variant.id,
          variantName: variant.name,
          branchId,
          branchName: names.get(branchId) ?? r.location_name ?? undefined,
          available: Number(r.qty_available ?? 0),
        });
      }
    }
    return levels;
  }

  async listBranches() {
    const { locations } = await this.call("/locations.json");
    return (locations as Row[]).map((l) => ({
      id: String(l.id),
      name: String(l.name ?? ""),
      address: join([l.address1, l.address2, l.district, l.province]),
    }));
  }

  async findCustomers(query: string) {
    const q = new URLSearchParams({ query, limit: "10" });
    const { customers } = await this.call(`/customers/search.json?${q}`);
    return (customers as Row[]).map(toCustomer);
  }

  async findOrders(query: string) {
    if (isPhone(query)) {
      // Orders can't be filtered by phone either: take the last order of
      // each customer with that phone.
      const { customers } = await this.call(
        `/customers/search.json?${new URLSearchParams({ query, limit: "3" })}`,
      );
      const ids = (customers as Row[])
        .map((c) => c.last_order_id)
        .filter((v) => v != null);
      const orders = await Promise.all(
        ids.map((o) =>
          this.call(`/orders/${Number(o)}.json`).then((r) => r.order),
        ),
      );
      return orders.map(toOrder);
    }
    const code = query.replace(/^#/, "").trim();
    for (let page = 1; page <= ORDER_PAGES; page++) {
      const q = new URLSearchParams({
        limit: "50",
        page: String(page),
        status: "any",
        order: "created_at desc",
      });
      const { orders } = await this.call(`/orders.json?${q}`);
      const hit = (orders as Row[]).filter(
        (o) =>
          String(o.order_number) === code ||
          String(o.name).replace(/^#/, "") === code,
      );
      if (hit.length) return hit.map(toOrder);
      if ((orders as Row[]).length < 50) break;
    }
    return [];
  }

  async createCustomer(c: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
  }) {
    const { customer } = await this.call("/customers.json", {
      method: "POST",
      body: JSON.stringify({
        customer: {
          ...splitName(c.name),
          phone: c.phone,
          email: c.email,
          addresses: c.address
            ? [{ address1: c.address, phone: c.phone }]
            : undefined,
        },
      }),
    });
    return toCustomer(customer);
  }

  async createOrder(o: Parameters<Shop["createOrder"]>[0]) {
    const address = {
      ...splitName(o.customerName),
      phone: o.phone,
      address1: o.address?.line,
    };
    const { order } = await this.call("/orders.json", {
      method: "POST",
      body: JSON.stringify({
        order: {
          line_items: o.items.map((i) => ({
            variant_id: id(i.variantId),
            quantity: i.quantity,
          })),
          customer: o.customerId ? { id: id(o.customerId) } : undefined,
          billing_address: address,
          shipping_address: address,
          note: o.note,
          location_id: o.branchId ? id(o.branchId) : undefined,
        },
      }),
    });
    return toOrder(order);
  }
}

function toProduct(p: Row): Product {
  return {
    id: String(p.id),
    name: String(p.title ?? ""),
    variants: ((p.variants ?? []) as Row[]).map((v) => ({
      id: String(v.id),
      name: String(v.title ?? ""),
      sku: v.sku || undefined,
      price: Number(v.price ?? 0),
      available:
        v.inventory_quantity == null ? undefined : Number(v.inventory_quantity),
    })),
  };
}

function toCustomer(c: Row): Customer {
  const a = c.default_address ?? (c.addresses as Row[] | undefined)?.[0];
  return {
    id: String(c.id),
    name: join([c.last_name, c.first_name], " ") ?? "",
    phone: c.phone || a?.phone || undefined,
    email: c.email || undefined,
    address: a ? join([a.address1, a.district, a.province]) : undefined,
  };
}

function toOrder(o: Row): Order {
  const a = o.shipping_address ?? o.billing_address ?? {};
  return {
    id: String(o.id),
    code: String(o.name ?? o.order_number ?? o.id),
    status:
      join(
        [
          o.cancelled_status === "cancelled" ? "cancelled" : o.closed_status,
          o.confirmed_status,
          o.financial_status,
          o.fulfillment_status,
        ],
        " / ",
      ) ?? "",
    total: Number(o.total_price ?? 0),
    createdAt: o.created_at ?? undefined,
    customerName: a.name || join([a.last_name, a.first_name], " ") || undefined,
    phone: a.phone || o.phone || undefined,
    items: ((o.line_items ?? []) as Row[]).map((i) => ({
      name: join([i.title ?? i.name, i.variant_title], " - ") ?? "",
      quantity: Number(i.quantity ?? 0),
      price: Number(i.price ?? 0),
    })),
  };
}

/** Haravan ids are numbers; refuse anything else before it reaches a URL. */
function id(value: string): number {
  if (!/^\d+$/.test(value))
    throw new ShopError(`"${value}" is not a Haravan id.`);
  return Number(value);
}
