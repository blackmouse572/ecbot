import { AuthLayout } from "@/components/layout/auth-layout/auth-layout";
import { MainLayout } from "@/components/layout/main-layout";
import { SettingsLayout } from "@/components/layout/main-layout/setting-layout";
import { WorkspaceSettingsLayout } from "@/components/layout/main-layout/workspace-setting-layout";
import type {
  AccountGetDetailResponseDto,
  ChatbotGetDetailResponseDto,
  KnowledgeItemResponseDto,
  RoleGetResponseDto,
} from "@repo/client";
import { t } from "i18next";
import { Navigate, type RouteObject, type UIMatch } from "react-router-dom";
import { ProtectedRoute } from "../components/auth/protected-routes";
import { ErrorBoundary, WorkspaceNotFound } from "../components/error";
import {
  FeatureRoute,
  featureBreadcrumb,
  featureRouteLoader,
} from "../components/feature-route";
import { ROUTES } from "./constants";
import { enterpriseRoutes } from "./enterprise.routes";
import { enterpriseSettingsRoutes } from "./enterprise.settings";
import { RootRedirect } from "./root/root-redirect";

const membersBreadcrumb = () => t("app.nav.members.header");
const loadMembersList = () => import("./members/members-list");

const workspaceMemberChildren: RouteObject[] = [
  {
    path: "",
    loader: (params) =>
      loadMembersList().then((res) => res.membersLoader(params)),
    lazy: loadMembersList,
  },
  // Old links (emails, bookmarks): invitations and join requests now sit on
  // top of the Đội ngũ page.
  { path: ROUTES.Invitations, element: <Navigate to=".." replace /> },
  { path: ROUTES.JoinRequests, element: <Navigate to=".." replace /> },
  {
    path: ":id",
    ErrorBoundary: ErrorBoundary,
    lazy: async function () {
      const { loader, Breadcrumb, Component } =
        await import("./members/members-details");
      return {
        Component,
        loader,
        handle: {
          breadcrumb: (match: UIMatch<AccountGetDetailResponseDto>) => (
            <Breadcrumb {...match} />
          ),
        },
      };
    },
    children: [
      {
        path: "assign",
        lazy: () => import("./members/members-assign-role"),
      },
    ],
  },
];

// `handle.private` marks pages that show customer data, secrets or account
// details: the shell tags them `data-private`, so any analytics an overlay
// adds masks them. Harmless without one.
function getRouteMaps(): RouteObject[] {
  return [
    {
      path: "/",
      Component: ProtectedRoute,
      children: [
        {
          index: true,
          Component: RootRedirect,
        },
      ],
    },
    {
      Component: ProtectedRoute,
      ErrorBoundary: ErrorBoundary,
      children: [
        {
          path: ":workspaceSlug",
          Component: MainLayout,
          children: [
            // Errors below render inside the shell: sidebar and breadcrumb
            // stay, with Thử lại and Quay lại (DESIGN.md, errors).
            {
              ErrorBoundary: ErrorBoundary,
              children: [
                {
                  path: "",
                  element: <Navigate to={ROUTES.Dashboard} replace />,
                },
                {
                  path: ROUTES.Dashboard,
                  handle: {
                    breadcrumb: () => t("app.nav.dashboard.header"),
                  },
                  lazy: () => import("./dashboard"),
                  children: [
                    {
                      path: ROUTES.KnowledgeGaps,
                      lazy: () => import("./dashboard/knowledge-gaps"),
                    },
                  ],
                },
                {
                  path: ROUTES.More,
                  handle: {
                    breadcrumb: () => t("app.nav.more"),
                  },
                  lazy: () => import("./more"),
                },
                {
                  path: ROUTES.Activities,
                  handle: {
                    breadcrumb: () => t("app.nav.activity.header"),
                  },
                  loader: (params) =>
                    import("./activity/activity-list/loader").then((res) =>
                      res.activityLoader(params),
                    ),
                  lazy: () => import("./activity/activity-list"),
                },
                {
                  path: ROUTES.Accounts,
                  handle: {
                    private: true,
                    breadcrumb: () => t("app.nav.accounts.header"),
                  },
                  children: [
                    {
                      index: true,
                      loader: (params) =>
                        import("./accounts/accounts-list").then((res) =>
                          res.accountLoader(params),
                        ),
                      lazy: () => import("./accounts/accounts-list"),
                    },
                    {
                      path: "create",
                      lazy: () => import("./accounts/account-create"),
                    },
                    {
                      path: "import",
                      lazy: () => import("./accounts/account-imports"),
                    },
                    {
                      path: ":id",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./accounts/accounts-details");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (
                              match: UIMatch<AccountGetDetailResponseDto>,
                            ) => <Breadcrumb {...match} />,
                          },
                        };
                      },
                      children: [
                        {
                          path: "callback-url/edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./accounts/account-callback-url-edit"),
                        },
                        {
                          path: "allowed-origins/edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./accounts/account-allowed-origins-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Conversations,
                  handle: {
                    private: true,
                    // Its own second column (Lọc nhanh, Kênh) takes the
                    // room, so the main sidebar folds to icons.
                    railSidebar: true,
                    breadcrumb: () => t("conversations.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  lazy: () => import("./conversations/conversations-shell"),
                  children: [
                    {
                      index: true,
                      lazy: () => import("./conversations/conversation-empty"),
                    },
                    {
                      path: ":id",
                      // The composer needs the bottom of a phone screen.
                      handle: { hideTabBar: true },
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./conversations/conversation-detail"),
                      children: [
                        {
                          // Dạy bot: this chat's questions, to answer.
                          path: ROUTES.KnowledgeGaps,
                          lazy: () => import("./dashboard/knowledge-gaps"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Chatbot,
                  handle: {
                    breadcrumb: () => t("chatbot.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      path: "",
                      lazy: () => import("./chatbot/chatbot-list"),
                    },
                    {
                      path: "create",
                      lazy: () => import("./chatbot/chatbot-create"),
                    },
                    {
                      path: ":id",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./chatbot/chatbot-details");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb(
                              match: UIMatch<ChatbotGetDetailResponseDto>,
                            ) {
                              return <Breadcrumb {...match} />;
                            },
                          },
                        };
                      },
                      children: [
                        {
                          // `edit`, `edit/messages`, `edit/handoff` or `edit/settings`: one
                          // drawer per card on the detail page.
                          path: "edit/:section?",
                          lazy: () => import("./chatbot/chatbot-edit"),
                        },
                      ],
                    },
                    {
                      path: ":id/clone",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./chatbot/chatbot-clone"),
                    },
                  ],
                },
                {
                  path: ROUTES.Followups,
                  handle: {
                    breadcrumb: () => t("followups.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  loader: (params) =>
                    import("./followups/followups-list/loader").then((res) =>
                      res.followupsLoader(params),
                    ),
                  lazy: () => import("./followups/followups-list"),
                },
                {
                  path: ROUTES.KnowledgeBase,
                  handle: {
                    private: true,
                    breadcrumb: () => t("knowledgeBase.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      path: "",
                      lazy: () =>
                        import("./knowledge-base/knowledge-base-list"),
                      loader: async (args) => {
                        const { knowledgeBaseListLoader } =
                          await import("./knowledge-base/knowledge-base-list/loader");
                        return knowledgeBaseListLoader(args);
                      },
                    },
                    {
                      path: ":knowledgeBaseId/item/create",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () =>
                        import("./knowledge-base/knowledge-item-create"),
                    },
                    {
                      path: ":knowledgeBaseId/item/:id",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { Breadcrumb, loader, Component } =
                          await import("./knowledge-base/knowledge-item-details");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (
                              match: UIMatch<KnowledgeItemResponseDto>,
                            ) => <Breadcrumb {...match} />,
                          },
                        };
                      },
                      children: [
                        {
                          path: "edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./knowledge-base/knowledge-item-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Tools,
                  handle: {
                    private: true,
                    breadcrumb: () => t("tools.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      index: true,
                      lazy: () => import("./tools/tools-list"),
                    },
                    {
                      path: "new",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./tools/tool-new"),
                    },
                    {
                      path: "new/http",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./tools/tool-new-http"),
                    },
                    {
                      path: "new/mcp",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./tools/tool-new-mcp"),
                    },
                    {
                      path: "marketplace",
                      ErrorBoundary: ErrorBoundary,
                      handle: {
                        breadcrumb: () => t("tools.marketplace.title"),
                      },
                      children: [
                        {
                          index: true,
                          lazy: () => import("./tools/marketplace"),
                        },
                        {
                          path: "callback",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./tools/marketplace-callback"),
                        },
                        {
                          path: ":slug",
                          ErrorBoundary: ErrorBoundary,
                          lazy: async function () {
                            const { loader, Breadcrumb, Component } =
                              await import("./tools/marketplace-install");
                            return {
                              Component,
                              loader,
                              handle: {
                                breadcrumb: (match: UIMatch) => (
                                  <Breadcrumb {...match} />
                                ),
                              },
                            };
                          },
                        },
                      ],
                    },
                    {
                      path: ":toolId",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./tools/tool-detail");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (match: UIMatch) => (
                              <Breadcrumb {...match} />
                            ),
                          },
                        };
                      },
                      children: [
                        {
                          path: "edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./tools/tool-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Skills,
                  handle: {
                    breadcrumb: () => t("skills.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      index: true,
                      lazy: () => import("./skills/skills-list"),
                    },
                    {
                      path: "create",
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./skills/skill-create"),
                    },
                    {
                      path: ":skillId",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./skills/skill-detail");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (match: UIMatch) => (
                              <Breadcrumb {...match} />
                            ),
                          },
                        };
                      },
                      children: [
                        {
                          path: "edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./skills/skill-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Marketing,
                  loader: featureRouteLoader,
                  ErrorBoundary: ErrorBoundary,
                  element: <FeatureRoute flag="marketing" />,
                  children: [
                    {
                      path: "",
                      // Only the overview says Tổng quan: Bài đăng and Chiến
                      // dịch have their own sidebar items, so they stand alone.
                      handle: {
                        breadcrumb: featureBreadcrumb("marketing", () =>
                          t("marketing.overview.navTitle"),
                        ),
                      },
                      lazy: () => import("./marketing/marketing-overview"),
                      children: [
                        {
                          path: "send/:preset",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./marketing/marketing-send-create"),
                        },
                        {
                          path: "custom",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./marketing/marketing-send-custom"),
                        },
                        {
                          path: "settings",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./marketing/marketing-settings"),
                        },
                      ],
                    },
                    {
                      path: "arrivals",
                      handle: {
                        breadcrumb: () => t("customerArrival.report.navTitle"),
                      },
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./marketing/marketing-arrivals"),
                    },
                    {
                      path: "posts",
                      handle: {
                        breadcrumb: () => t("marketing.posts.navTitle"),
                      },
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./marketing/marketing-post-list"),
                      children: [
                        {
                          path: "new",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./marketing/marketing-post-compose"),
                        },
                        {
                          path: ":postId/edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: async () => ({
                            Component: (
                              await import("./marketing/marketing-post-compose/marketing-post-edit")
                            ).MarketingPostEdit,
                          }),
                        },
                        {
                          path: "suggest-settings",
                          ErrorBoundary: ErrorBoundary,
                          lazy: async () => ({
                            Component: (
                              await import("./marketing/marketing-post-suggest-settings/marketing-post-suggest-settings")
                            ).MarketingPostSuggestSettings,
                          }),
                        },
                        {
                          path: "profile/:section",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./marketing/marketing-profile-edit"),
                        },
                      ],
                    },
                    {
                      path: "sends",
                      handle: {
                        breadcrumb: () => t("marketing.sends.navTitle"),
                      },
                      children: [
                        {
                          path: "",
                          lazy: () => import("./marketing/marketing-send-list"),
                        },
                        {
                          path: ":sendId",
                          ErrorBoundary: ErrorBoundary,
                          lazy: async function () {
                            const { loader, Breadcrumb, Component } =
                              await import("./marketing/marketing-send-detail");
                            return {
                              Component,
                              loader,
                              handle: {
                                breadcrumb: (match: UIMatch) => (
                                  <Breadcrumb {...match} />
                                ),
                              },
                            };
                          },
                          children: [
                            {
                              path: "edit",
                              ErrorBoundary: ErrorBoundary,
                              lazy: () =>
                                import("./marketing/marketing-send-edit"),
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.CustomerSources,
                  handle: {
                    breadcrumb: featureBreadcrumb("customerSources", () =>
                      t("customerSources.title"),
                    ),
                  },
                  loader: featureRouteLoader,
                  ErrorBoundary: ErrorBoundary,
                  element: <FeatureRoute flag="customerSources" />,
                  children: [
                    {
                      path: "",
                      lazy: () => import("./sources/source-list"),
                      children: [
                        {
                          path: "create",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./sources/source-create"),
                        },
                      ],
                    },
                    {
                      path: ":sourceId",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./sources/source-detail");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (match: UIMatch) => (
                              <Breadcrumb {...match} />
                            ),
                          },
                        };
                      },
                      children: [
                        {
                          path: "edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./sources/source-edit"),
                        },
                        {
                          path: "share",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./sources/source-share"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Orders,
                  handle: {
                    private: true,
                    breadcrumb: () => t("orders.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      path: "",
                      lazy: () => import("./orders/order-list"),
                      children: [
                        {
                          path: "create",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/order-create"),
                        },
                        {
                          path: "import",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/order-import"),
                        },
                        {
                          path: ":orderId",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/order-detail"),
                        },
                        {
                          path: ":orderId/edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/order-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.ProductGroups,
                  handle: {
                    private: true,
                    breadcrumb: () => t("orders.groups.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      path: "",
                      lazy: () => import("./orders/product-group-list"),
                      children: [
                        {
                          // The one create route on a drawer, not a focus modal:
                          // a group is two fields, and create shares edit's drawer.
                          path: "create",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/product-group-edit"),
                        },
                        {
                          path: ":groupId/edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/product-group-edit"),
                        },
                        {
                          path: "import",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./orders/order-import"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.Customers,
                  handle: {
                    private: true,
                    breadcrumb: () => t("customers.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  children: [
                    {
                      path: "",
                      lazy: () => import("./customers/customer-list"),
                    },
                    {
                      // Under Khách hàng so the breadcrumb reads
                      // "Khách hàng / Hồ sơ trùng"; ROUTES.CustomerSuggestions
                      // stays the full path for links.
                      path: "suggestions",
                      handle: {
                        breadcrumb: () => t("customers.suggestions.title"),
                      },
                      ErrorBoundary: ErrorBoundary,
                      lazy: () => import("./customers/suggestions"),
                      children: [
                        {
                          path: ":suggestionId",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () =>
                            import("./customers/suggestions/merge-review"),
                        },
                      ],
                    },
                    {
                      path: ":customerId",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { Breadcrumb, Component } =
                          await import("./customers/customer-detail");
                        return {
                          Component,
                          handle: {
                            breadcrumb: (match: UIMatch) => (
                              <Breadcrumb {...match} />
                            ),
                          },
                        };
                      },
                    },
                  ],
                },
                {
                  path: ROUTES.CustomerTags,
                  handle: {
                    breadcrumb: () => t("settings.customerTags.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  lazy: () => import("./customers/tags"),
                },
                // Enterprise overlay routes (src/ee/**/routes.tsx) — {} when absent.
                ...enterpriseRoutes(),
                // Unknown workspace paths: a 404 inside the shell.
                { path: "*", Component: WorkspaceNotFound },
              ],
            },
          ],
        },
        {
          // Workspace-scoped settings — own sidebar, sibling of the main layout
          path: `:workspaceSlug/${ROUTES.Settings}`,
          Component: WorkspaceSettingsLayout,
          ErrorBoundary: ErrorBoundary,
          children: [
            // Errors below keep the settings sidebar.
            {
              ErrorBoundary: ErrorBoundary,
              children: [
                {
                  index: true,
                  // Relative on purpose: resolves against :workspaceSlug/settings.
                  // Only valid while ROUTES.Workspace stays a leading-slash-less
                  // segment — a leading slash would escape to /workspace.
                  element: <Navigate to={ROUTES.Workspace} replace />,
                },
                {
                  path: ROUTES.Workspace,
                  ErrorBoundary: ErrorBoundary,
                  lazy: async function () {
                    const { loader, Breadcrumb, Component } =
                      await import("./workspace/workspace-details");
                    return {
                      Component,
                      loader,
                      handle: {
                        breadcrumb: () => <Breadcrumb />,
                      },
                    };
                  },
                  children: [
                    {
                      path: "edit",
                      handle: {
                        breadcrumb: () => t("workspace.edit.title"),
                      },
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./workspace/workspace-edit");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: () => <Breadcrumb />,
                          },
                        };
                      },
                    },
                  ],
                },
                {
                  path: ROUTES.WorkspaceMember,
                  handle: { private: true, breadcrumb: membersBreadcrumb },
                  children: workspaceMemberChildren,
                },
                {
                  path: ROUTES.WorkspaceRoles,
                  handle: {
                    breadcrumb: () => t("app.nav.roles.header"),
                  },
                  children: [
                    {
                      index: true,
                      // No loader: the list is owner-only, so the page checks
                      // the ability before it fetches.
                      lazy: () => import("./members/role-list"),
                    },
                    {
                      path: "create",
                      lazy: () => import("./members/role-create"),
                    },
                    {
                      path: ":id",
                      ErrorBoundary: ErrorBoundary,
                      lazy: async function () {
                        const { loader, Breadcrumb, Component } =
                          await import("./members/role-detail");
                        return {
                          Component,
                          loader,
                          handle: {
                            breadcrumb: (
                              match: UIMatch<RoleGetResponseDto>,
                            ) => <Breadcrumb {...match} />,
                          },
                        };
                      },
                      children: [
                        {
                          path: "edit",
                          ErrorBoundary: ErrorBoundary,
                          lazy: () => import("./members/role-edit"),
                        },
                      ],
                    },
                  ],
                },
                {
                  path: ROUTES.ClientCredentials,
                  handle: {
                    private: true,
                    breadcrumb: () => t("settings.clientCredentials.title"),
                  },
                  ErrorBoundary: ErrorBoundary,
                  lazy: () => import("./settings/client-credentials"),
                },
                ...enterpriseSettingsRoutes(),
              ],
            },
          ],
        },
      ],
    },
    {
      // Settings routes - not nested under workspace slug
      Component: ProtectedRoute,
      ErrorBoundary: ErrorBoundary,
      children: [
        {
          path: ROUTES.Settings,
          handle: {
            breadcrumb: () => t("app.nav.settings.header"),
          },
          ErrorBoundary: ErrorBoundary,
          Component: SettingsLayout,
          children: [
            {
              path: ROUTES.Profile,
              handle: {
                private: true,
                breadcrumb: () => t("app.nav.settings.myAccount"),
              },
              lazy: () => import("./profile/profile-detail"),
              children: [
                {
                  path: "edit",
                  ErrorBoundary: ErrorBoundary,
                  lazy: () => import("./profile/profile-edit"),
                },
              ],
            },
            {
              path: ROUTES.Preferences,
              handle: {
                breadcrumb: () => t("app.nav.settings.preferences"),
              },
              lazy: () => import("./profile/preferences"),
            },
            {
              // Đổi mật khẩu now lives in Hồ sơ; old links land there.
              path: ROUTES.ChangePassword,
              element: <Navigate to={`../${ROUTES.Profile}`} replace />,
            },
            {
              path: ROUTES.Sessions,
              handle: {
                private: true,
                breadcrumb: () => t("app.nav.settings.sessions"),
              },
              lazy: () => import("./profile/sessions"),
            },
          ],
        },
      ],
    },
    {
      // OAuth popup callback — opened in a fresh window/tab that doesn't
      // share the in-memory access token with the opener, so it must not
      // sit behind ProtectedRoute. It only reads code/error from the query
      // and reports them to the opener tab (see account-callback.tsx).
      path: ROUTES.AccountCallback,
      handle: { private: true },
      ErrorBoundary: ErrorBoundary,
      lazy: () => import("./accounts/account-callback"),
    },
    // Onboard routes
    {
      Component: ProtectedRoute,
      children: [
        {
          path: ROUTES.Onboard,
          children: [
            {
              index: true,
              lazy: () => import("./onboard/onboard-select"),
            },
            {
              path: ROUTES.OnboardJoin,
              lazy: () => import("./onboard/onboard-join"),
            },
            {
              path: ROUTES.OnboardCreate,
              lazy: () => import("./onboard/onboard-create"),
            },
            {
              path: ROUTES.OnboardOrders,
              lazy: () => import("./onboard/onboard-orders"),
            },
          ],
        },
        {
          path: ROUTES.OnboardJoin,
          children: [
            {
              index: true,
              lazy: () => import("./join"),
            },
          ],
        },
        // An AI assistant signing in to the Ecbot MCP server (OAuth consent).
        {
          path: ROUTES.McpConnect,
          lazy: () => import("./mcp-connect"),
        },
      ],
    },
    {
      Component: AuthLayout,
      children: [
        {
          path: ROUTES.Login,
          lazy: () => import("./auth/login"),
        },
        { path: ROUTES.SignUp, lazy: () => import("./auth/signup") },
        {
          path: ROUTES.VerifyEmail,
          lazy: () => import("./auth/verify-email"),
        },
        {
          path: ROUTES.ForgotPassword,
          lazy: () => import("./auth/forgot-password"),
        },
        {
          path: ROUTES.ResetPassword,
          lazy: () => import("./auth/reset-password"),
        },
      ],
    },
    // Outside ProtectedRoute (no session) and outside AuthLayout (which
    // redirects signed-in users away — an operator must be able to open the
    // link they just shared).
    {
      path: ROUTES.SharedPreview,
      ErrorBoundary: ErrorBoundary,
      lazy: () => import("./preview"),
    },
    // Also outside ProtectedRoute: the visitor is anonymous and this renders
    // inside an iframe on the customer's own site.
    {
      path: ROUTES.Widget,
      ErrorBoundary: ErrorBoundary,
      lazy: () => import("./widget"),
    },
    // Login-free bootstrap: exchanges the one-time code from the admin portal
    // for a tab-scoped impersonation token, so it cannot sit behind
    // ProtectedRoute or AuthLayout (which bounces signed-in users).
    {
      path: ROUTES.Impersonate,
      ErrorBoundary: ErrorBoundary,
      lazy: () => import("./impersonate"),
    },
    {
      path: "*",
      lazy: () => import("./not-found"),
    },
  ];
}

// Export only the route map function for Fast Refresh compatibility
export { getRouteMaps };
