export interface EcchoToolkitDef {
    slug: string;
    name: string;
    description: string;
    logo?: string;
    categories: Array<{ id: string; name: string }>;
    baseUrl: string;
    /**
     * Served by the commerce-mcp Worker (github.com/blackmouse572/commerce-mcp)
     * at <commerce server>/<this path>. The server address is the
     * ECCHO_COMMERCE_MCP_URL system setting, then env; the catalog resolves
     * it, and with neither set the toolkit stays off the marketplace.
     */
    commercePath?: string;
    mcpPath: string;
    authorizePath: string;
}

const COMMERCE_CATEGORIES = [
    { id: 'ecommerce', name: 'E-commerce' },
    { id: 'inventory', name: 'Inventory' },
];

export const ECCHO_TOOLKITS: EcchoToolkitDef[] = [
    {
        slug: 'kiotviet',
        name: 'KiotViet',
        description:
            'Integrate KiotViet retail management — inventory, orders, customers, and sales via KiotViet Retail API.',
        logo: undefined,
        categories: [
            { id: 'ecommerce', name: 'E-commerce' },
            { id: 'inventory', name: 'Inventory' },
        ],
        baseUrl: process.env['ECCHO_KIOTVIET_MCP_URL'] ?? '',
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
    {
        slug: 'sapo',
        name: 'Sapo',
        description:
            'Let your chatbot look up products, stock, customers and orders in Sapo, and create draft orders for you to confirm.',
        categories: COMMERCE_CATEGORIES,
        baseUrl: '',
        commercePath: 'sapo',
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
    {
        slug: 'pancake',
        name: 'Pancake POS',
        description:
            'Let your chatbot look up products, stock, customers and orders in Pancake POS, and create new orders for you to confirm.',
        categories: COMMERCE_CATEGORIES,
        baseUrl: '',
        commercePath: 'pancake',
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
    {
        slug: 'haravan',
        name: 'Haravan',
        description:
            'Let your chatbot look up products, stock, customers and orders in Haravan, and create orders for you to confirm.',
        categories: COMMERCE_CATEGORIES,
        baseUrl: '',
        commercePath: 'haravan',
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
];
