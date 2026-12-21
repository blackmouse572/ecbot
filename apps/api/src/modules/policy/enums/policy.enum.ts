export enum ENUM_POLICY_ACTION {
    MANAGE = 'manage',
    READ = 'read',
    CREATE = 'create',
    UPDATE = 'update',
    DELETE = 'delete',
}

export enum ENUM_POLICY_SUBJECT {
    ACCOUNT = 'ACCOUNT',
    AUTH = 'AUTH',
    API_KEY = 'API_KEY',
    COUNTRY = 'COUNTRY',
    ROLE = 'ROLE',
    USER = 'USER',
    SESSION = 'SESSION',
    ACTIVITY = 'ACTIVITY',
    DASHBOARD = 'DASHBOARD',
    UTILITIES = 'UTILITIES',
    WORKSPACE = 'WORKSPACE',
    CHATBOT = 'CHATBOT',
    // Order and product group events (#498). Older rows from the removed
    // first order module carry it too.
    ORDER = 'ORDER',
    MEMBER = 'MEMBER',
    RAG = 'RAG',
    KNOWLEDGE_BASE = 'KNOWLEDGE_BASE',
    TOOL = 'TOOL',
    CUSTOMER = 'CUSTOMER',
    /**
     * A customer's personal data as a whole: export (READ) and permanent
     * erasure (DELETE). Separate from CUSTOMER so the Sales role's
     * `manage CUSTOMER` does not cover it.
     */
    CUSTOMER_DATA = 'CUSTOMER_DATA',
    CONTACT_POINT = 'CONTACT_POINT',
    CONVERSATION = 'CONVERSATION',
    // Marketing tools for shops: overview, audiences, sends, customer
    // sources and product groups (#502-#507). Split from CUSTOMER so the
    // Sales role can work customers without them.
    MARKETING = 'MARKETING',
    INVITATION = 'INVITATION',
    CLIENT_CREDENTIAL = 'CLIENT_CREDENTIAL',
    INTEGRATION = 'INTEGRATION',
    SKILL = 'SKILL',
    WAITLIST = 'WAITLIST',
    TOKEN_USAGE = 'TOKEN_USAGE',
    PLAN = 'PLAN',
}

export enum ENUM_POLICY_ROLE_TYPE {
    SUPER_ADMIN = 'SUPER_ADMIN',
    ADMIN = 'ADMIN',
    USER = 'USER',
    WORKSPACE_OWNER = 'WORKSPACE_OWNER',
    WORKSPACE_MEMBER = 'WORKSPACE_MEMBER',
}
