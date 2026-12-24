export interface EcchoToolkitDef {
    slug: string;
    name: string;
    description: string;
    logo?: string;
    categories: Array<{ id: string; name: string }>;
    baseUrl: string;
    mcpPath: string;
    authorizePath: string;
}

/**
 * The commerce-mcp Worker (github.com/blackmouse572/commerce-mcp) serves
 * one platform per path. Empty when the Worker isn't configured, which
 * keeps its toolkits off the marketplace.
 */
export const commerceUrl = (path: string): string => {
    const base = (process.env['ECCHO_COMMERCE_MCP_URL'] ?? '').replace(
        /\/+$/,
        ''
    );
    return base ? `${base}/${path}` : '';
};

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
        baseUrl: commerceUrl('sapo'),
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
    {
        slug: 'pancake',
        name: 'Pancake POS',
        description:
            'Let your chatbot look up products, stock, customers and orders in Pancake POS, and create new orders for you to confirm.',
        categories: COMMERCE_CATEGORIES,
        baseUrl: commerceUrl('pancake'),
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
    {
        slug: 'haravan',
        name: 'Haravan',
        description:
            'Let your chatbot look up products, stock, customers and orders in Haravan, and create orders for you to confirm.',
        categories: COMMERCE_CATEGORIES,
        baseUrl: commerceUrl('haravan'),
        mcpPath: '/mcp',
        authorizePath: '/authorize',
    },
];
