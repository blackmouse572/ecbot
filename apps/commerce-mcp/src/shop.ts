import type * as z from "zod";

// What every provider gives the agent, in one shape: the agent learns one
// set of tools and the shop's platform only changes where they point.
// Ids are strings whatever the platform uses; money is in the shop's
// currency (VND for every wave 1 platform).

export interface Variant {
  id: string;
  name: string;
  sku?: string;
  price: number;
  /** Total stock for sale, when the platform reports it on the variant. */
  available?: number;
}

export interface Product {
  id: string;
  name: string;
  variants: Variant[];
  description?: string;
}

export interface Branch {
  id: string;
  name: string;
  address?: string;
}

export interface StockLevel {
  variantId: string;
  variantName: string;
  branchId: string;
  branchName?: string;
  available: number;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface Order {
  id: string;
  /** The number the shop and its customers use, such as "#1001". */
  code: string;
  status: string;
  total: number;
  createdAt?: string;
  customerName?: string;
  phone?: string;
  items: { name: string; quantity: number; price: number }[];
}

export interface NewCustomer {
  name: string;
  phone: string;
  email?: string;
  address?: string;
}

export interface NewOrder {
  customerName: string;
  phone: string;
  customerId?: string;
  items: { productId: string; variantId: string; quantity: number }[];
  /** As the provider's addressSchema declares it. */
  address?: Record<string, string>;
  note?: string;
  branchId?: string;
}

/** One connected shop on one platform. */
export interface Shop {
  /** Throws a ShopError unless the credentials work. */
  ping(): Promise<void>;
  searchProducts(query: string, limit: number): Promise<Product[]>;
  getProduct(productId: string): Promise<Product>;
  checkStock(productId: string): Promise<StockLevel[]>;
  listBranches(): Promise<Branch[]>;
  findCustomers(query: string): Promise<Customer[]>;
  findOrders(query: string): Promise<Order[]>;
  createCustomer(customer: NewCustomer): Promise<Customer>;
  createOrder(order: NewOrder): Promise<Order>;
}

/** A field on the provider's connect page. */
export interface CredentialField {
  name: string;
  label: string;
  secret?: boolean;
  placeholder?: string;
  hint?: string;
}

export interface ExtraTool {
  /** Without the provider prefix, which is added for every tool. */
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodObject;
  run(shop: Shop, args: Record<string, unknown>): Promise<unknown>;
}

export interface Provider {
  /** URL path segment and tool name prefix. */
  id: string;
  name: string;
  /** Connect page: where the shop finds its credentials, in Vietnamese. */
  help: string;
  fields: CredentialField[];
  connect(credentials: Record<string, string>): Shop;
  /** What create_order makes on this platform, for the tool description. */
  orderKind: string;
  /** The create_order `address` argument, which differs by platform. */
  addressSchema: z.ZodType<Record<string, string> | undefined>;
  /** Read-only tools beyond the shared set, for what only this platform needs. */
  extraTools?: ExtraTool[];
}
