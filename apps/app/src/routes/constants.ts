/**
 * Application route constants
 * Used for consistent route naming throughout the application
 */
export const ROUTES = {
  Accounts: "accounts",
  Activities: "activities",
  Chatbot: "chatbot",
  Comments: "comments",
  Conversations: "conversations",
  Dashboard: "dashboard",
  /** "Bổ sung kiến thức", under the dashboard. */
  KnowledgeGaps: "knowledge-gaps",
  KnowledgeBase: "knowledge-base",
  Login: "login",
  SignUp: "signup",
  VerifyEmail: "verify-email",
  ForgotPassword: "forgot-password",
  ResetPassword: "reset-password",
  // First run of a self-hosted server: create the admin account.
  Setup: "setup",
  SetupAi: "setup/ai",
  // Public, login-free chatbot preview behind a signed share link.
  SharedPreview: "preview/:token",
  // Login-free bootstrap that exchanges an impersonation code, then redirects.
  Impersonate: "impersonate",
  // Loaded inside the iframe that public/widget.js injects on a customer site.
  Widget: "widget/:key",
  Settings: "settings",
  Profile: "profile",
  Preferences: "preferences",
  ChangePassword: "change-password",
  Sessions: "sessions",
  CustomerTags: "customer-tags",
  ClientCredentials: "client-credentials",
  /** Settings › Máy chủ này (self-hosted servers, superadmin). */
  ServerAccess: "server-access",
  /** Settings › Máy chủ này › AI: providers and how each AI feature runs. */
  ServerAi: "server-ai",
  Customers: "customers",
  CustomerSuggestions: "customers/suggestions",
  CustomerSources: "sources",
  Marketing: "marketing",
  /** Thêm, the phone tab with every page the other tabs leave out. */
  More: "more",
  // Old Đơn hàng page, redirects to Nhóm hàng.
  Orders: "orders",
  ProductGroups: "product-groups",
  Workspace: "workspace",
  WorkspaceMember: "members",
  WorkspaceRoles: "roles",
  WorkspaceSetting: "workspace-setting",
  Invitations: "invitations",
  JoinRequests: "join-requests",
  // Generic OAuth popup callback — :platform is cosmetic (facebook, zalo, …);
  // the callback page reads code/error from the query and postMessages back.
  AccountCallback: "auth/:platform/callback",
  McpConnect: "mcp/connect",
  Onboard: "onboard",
  OnboardJoin: "join",
  OnboardCreate: "create",
  OnboardOrders: "orders",
  Group: "group",
  Tools: "tools",
  Skills: "skills",
  Followups: "followups",
} as const;
