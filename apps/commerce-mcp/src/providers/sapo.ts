import * as z from "zod";
import { requestJson, ShopError } from "../http";
import { isPhone, join, splitName } from "../text";
import type {
  Customer,
  Order,
  Product,
  Provider,
  Shop,
  StockLevel,
} from "../shop";

// Sapo Admin API, the Shopify-style REST API at https://<store>.mysapo.net/admin,
// with a private app's key and secret as Basic auth. Endpoints and field
// names as nguyennguyenit/Sapo-MCP (MIT) verified them on a live store.

type Row = Record<string, any>;

export const sapo: Provider = {
  id: "sapo",
  name: "Sapo",
  help: "Trong trang quản trị Sapo, vào Ứng dụng > Ứng dụng riêng, tạo một ứng dụng có quyền đọc sản phẩm, kho, khách hàng, đơn hàng và quyền ghi khách hàng, đơn nháp. Dán API Key và API Secret của ứng dụng đó vào đây.",
  fields: [
    {
      name: "store",
      label: "Tên cửa hàng",
      placeholder: "tencuahang",
      hint: "Phần đầu của địa chỉ tencuahang.mysapo.net",
    },
    { name: "apiKey", label: "API Key" },
    { name: "apiSecret", label: "API Secret", secret: true },
  ],
  orderKind: "a draft order (đơn nháp)",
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
  connect: (credentials) => new SapoShop(credentials),
};

class SapoShop implements Shop {
  private readonly base: string;
  private readonly auth: string;

  constructor(c: Record<string, string>) {
    const store = storeName(c.store ?? "");
    this.base = `https://${store}.mysapo.net/admin`;
    this.auth = `Basic ${btoa(`${c.apiKey}:${c.apiSecret}`)}`;
  }

  private call<T = Row>(path: string, init: RequestInit = {}) {
    return requestJson<T>(`${this.base}${path}`, {
      ...init,
      headers: {
        Authorization: this.auth,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  }

  async ping() {
    await this.call("/store.json");
  }

  async searchProducts(query: string, limit: number) {
    const q = new URLSearchParams({ title: query, limit: String(limit) });
    const { products } = await this.call(`/products.json?${q}`);
    return (products as Row[]).map(toProduct);
  }

  async getProduct(productId: string) {
    const { product } = await this.call(`/products/${id(productId)}.json`);
    return toProduct(product);
  }

  async checkStock(productId: string) {
    const { product } = await this.call(`/products/${id(productId)}.json`);
    const names = new Map(
      (await this.listBranches()).map((b) => [b.id, b.name]),
    );
    const levels: StockLevel[] = [];
    for (const v of (product.variants ?? []) as Row[]) {
      // Stock is kept per inventory item, which has its own id, not the
      // variant's.
      if (v.inventory_item_id == null) continue;
      const { inventory_levels } = await this.call(
        `/inventory_levels.json?inventory_item_id=${Number(v.inventory_item_id)}`,
      );
      for (const level of inventory_levels as Row[]) {
        const branchId = String(level.location_id);
        levels.push({
          variantId: String(v.id),
          variantName: String(v.title ?? ""),
          branchId,
          branchName: names.get(branchId),
          available: Number(level.available ?? 0),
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
      address: join([l.address1, l.address2, l.city, l.province]),
    }));
  }

  async findCustomers(query: string) {
    const q = new URLSearchParams({ query, limit: "10" });
    const { customers } = await this.call(`/customers.json?${q}`);
    return (customers as Row[]).map(toCustomer);
  }

  async findOrders(query: string) {
    const q = new URLSearchParams({ limit: "10" });
    q.set(isPhone(query) ? "phone" : "name", query.replace(/^#/, ""));
    const { orders } = await this.call(`/orders.json?${q}`);
    return (orders as Row[]).map(toOrder);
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
    const address = o.address?.line
      ? {
          ...splitName(o.customerName),
          phone: o.phone,
          address1: o.address.line,
        }
      : undefined;
    const { draft_order } = await this.call("/draft_orders.json", {
      method: "POST",
      body: JSON.stringify({
        draft_order: {
          line_items: o.items.map((i) => ({
            variant_id: id(i.variantId),
            quantity: i.quantity,
          })),
          customer: o.customerId ? { id: id(o.customerId) } : undefined,
          phone: o.phone,
          shipping_address: address,
          billing_address: address,
          note: o.note,
          location_id: o.branchId ? id(o.branchId) : undefined,
        },
      }),
    });
    return { ...toOrder(draft_order), status: "draft" };
  }
}

function toProduct(p: Row): Product {
  return {
    id: String(p.id),
    name: String(p.name ?? p.title ?? ""),
    variants: ((p.variants ?? []) as Row[]).map((v) => ({
      id: String(v.id),
      name: String(v.title ?? v.name ?? ""),
      sku: v.sku || undefined,
      price: Number(v.price ?? 0),
      available:
        v.inventory_quantity == null ? undefined : Number(v.inventory_quantity),
    })),
  };
}

function toCustomer(c: Row): Customer {
  const a = (c.addresses as Row[] | undefined)?.[0] ?? c.default_address;
  return {
    id: String(c.id),
    name: join([c.last_name, c.first_name], " ") ?? "",
    phone: c.phone || undefined,
    email: c.email || undefined,
    address: a ? join([a.address1, a.city, a.province]) : undefined,
  };
}

function toOrder(o: Row): Order {
  const a = o.shipping_address ?? o.billing_address ?? {};
  return {
    id: String(o.id),
    code: String(o.name ?? o.order_number ?? o.id),
    status:
      join([o.status, o.financial_status, o.fulfillment_status], " / ") ?? "",
    total: Number(o.total_price ?? 0),
    createdAt: o.created_on ?? undefined,
    customerName: join([a.last_name, a.first_name], " ") || a.name || undefined,
    phone: o.phone || a.phone || undefined,
    items: ((o.line_items ?? []) as Row[]).map((i) => ({
      name: join([i.title ?? i.name, i.variant_title], " - ") ?? "",
      quantity: Number(i.quantity ?? 0),
      price: Number(i.price ?? 0),
    })),
  };
}

// The shop may paste "tencuahang", "tencuahang.mysapo.net" or the full URL.
function storeName(raw: string): string {
  const name = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\.mysapo\.net.*$/, "")
    .replace(/\/.*$/, "");
  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new ShopError("The Sapo store name is not valid.");
  }
  return name;
}

/** Sapo ids are numbers; refuse anything else before it reaches a URL. */
function id(value: string): number {
  if (!/^\d+$/.test(value)) throw new ShopError(`"${value}" is not a Sapo id.`);
  return Number(value);
}
