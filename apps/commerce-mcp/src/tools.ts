import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { ShopError } from "./http";
import type { Provider, Shop } from "./shop";

// Annotations as in apps/mcp: Ecbot reads them to keep destructive tools
// off by default. No tool here deletes, cancels or changes a price.
const READS = { readOnlyHint: true };
const ADDS = { readOnlyHint: false, destructiveHint: false };

// The same eight tools for every platform, named <provider>_<tool> so a shop
// can connect two platforms to one chatbot without the names clashing.
export function registerShopTools(
  server: McpServer,
  provider: Provider,
  shop: Shop,
) {
  const on = provider.name;
  const name = (tool: string) => `${provider.id}_${tool}`;

  server.registerTool(
    name("search_products"),
    {
      title: `Search ${on} products`,
      description: `Search the shop's products on ${on} by name. Returns each match with its variants (size, colour...), price and, when ${on} reports it, stock for sale. Use the ids it returns with the other ${provider.id}_ tools.`,
      inputSchema: z.object({
        query: z.string().min(1).describe("Product name or part of it."),
        limit: z.number().int().min(1).max(20).optional(),
      }),
      annotations: READS,
    },
    guard(({ query, limit }) => shop.searchProducts(query, limit ?? 10)),
  );

  server.registerTool(
    name("get_product"),
    {
      title: `Get ${on} product`,
      description: `Get one product from ${on} with all its variants and prices.`,
      inputSchema: z.object({ productId: z.string().min(1) }),
      annotations: READS,
    },
    guard(({ productId }) => shop.getProduct(productId)),
  );

  server.registerTool(
    name("check_stock"),
    {
      title: `Check ${on} stock`,
      description: `How many of each variant of a product are for sale at each branch or warehouse on ${on}. Check before promising a customer an item is in stock.`,
      inputSchema: z.object({ productId: z.string().min(1) }),
      annotations: READS,
    },
    guard(({ productId }) => shop.checkStock(productId)),
  );

  server.registerTool(
    name("list_branches"),
    {
      title: `List ${on} branches`,
      description: `List the shop's branches, stores or warehouses on ${on}, with their addresses.`,
      inputSchema: z.object({}),
      annotations: READS,
    },
    guard(() => shop.listBranches()),
  );

  server.registerTool(
    name("find_customers"),
    {
      title: `Find ${on} customers`,
      description: `Find the shop's customers on ${on} by phone number, name or email.`,
      inputSchema: z.object({
        query: z.string().min(1).describe("Phone number, name or email."),
      }),
      annotations: READS,
    },
    guard(({ query }) => shop.findCustomers(query)),
  );

  server.registerTool(
    name("find_orders"),
    {
      title: `Find ${on} orders`,
      description: `Find orders on ${on} by order code or by the customer's phone number, newest first, with their status, items and total. Use it to answer "where is my order?".`,
      inputSchema: z.object({
        query: z
          .string()
          .min(1)
          .describe(
            "Order code (such as 1001) or the customer's phone number.",
          ),
      }),
      annotations: READS,
    },
    guard(({ query }) => shop.findOrders(query)),
  );

  server.registerTool(
    name("create_customer"),
    {
      title: `Create ${on} customer`,
      description: `Add a customer to the shop on ${on}. Look them up with ${provider.id}_find_customers first so you don't add the same person twice.`,
      inputSchema: z.object({
        name: z.string().min(1),
        phone: z.string().min(8),
        email: z.string().email().optional(),
        address: z.string().optional(),
      }),
      annotations: ADDS,
    },
    guard((customer) => shop.createCustomer(customer)),
  );

  server.registerTool(
    name("create_order"),
    {
      title: `Create ${on} order`,
      description: `Create ${provider.orderKind} on ${on} for the items the customer confirmed. Nothing is charged: the shop reviews and confirms it. Confirm the items, quantities, name, phone and address with the customer first. Use variant ids from ${provider.id}_search_products.`,
      inputSchema: z.object({
        customerName: z.string().min(1),
        phone: z.string().min(8),
        customerId: z
          .string()
          .optional()
          .describe(
            `The customer's id, when ${provider.id}_find_customers found them.`,
          ),
        items: z
          .array(
            z.object({
              productId: z.string().min(1),
              variantId: z.string().min(1),
              quantity: z.number().int().min(1),
            }),
          )
          .min(1)
          .max(50),
        address: provider.addressSchema,
        note: z.string().max(1000).optional(),
        branchId: z
          .string()
          .optional()
          .describe(
            `Branch or warehouse that fulfils the order, from ${provider.id}_list_branches. Leave out for the shop's default.`,
          ),
      }),
      annotations: ADDS,
    },
    guard((order) => shop.createOrder(order)),
  );

  for (const extra of provider.extraTools ?? []) {
    server.registerTool(
      name(extra.name),
      {
        title: extra.title,
        description: extra.description,
        inputSchema: extra.inputSchema,
        annotations: READS,
      },
      guard((args: Record<string, unknown>) => extra.run(shop, args)),
    );
  }
}

// Every tool answers with JSON, or with the error for the agent to relay.
function guard<A>(run: (args: A) => Promise<unknown>) {
  return async (args: A) => {
    try {
      return ok(await run(args));
    } catch (err) {
      return fail(err);
    }
  };
}

function ok(result: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(result) }],
  };
}

function fail(err: unknown) {
  const text =
    err instanceof ShopError
      ? err.message
      : `Unexpected error: ${err instanceof Error ? err.message : String(err)}`;
  return { isError: true, content: [{ type: "text" as const, text }] };
}
