import type { RoleGetResponseDto } from "@repo/client";
import { ROLE_SUBJECTS } from "../role-create/constants";

type Permission = RoleGetResponseDto["permissions"][number];

export type AreaAccess = {
  subject: (typeof ROLE_SUBJECTS)[number]["value"];
  labelKey: (typeof ROLE_SUBJECTS)[number]["labelKey"];
  level: "full" | "view" | "custom";
  /** The granted actions, for a custom level (create and update, ...). */
  actions: Permission["action"];
};

/**
 * What a role lets its holder do, one line per workspace area the role
 * reaches: "full" (manage), "view" (read only) as the role form sets them,
 * or "custom" for any other mix (built-in roles grant read, create and
 * update). Areas without access are left out.
 */
export const summarizePermissions = (permissions: Permission[]): AreaAccess[] =>
  ROLE_SUBJECTS.flatMap(({ value, labelKey }): AreaAccess[] => {
    const area = { subject: value, labelKey };
    const actions = permissions.find((p) => p.subject === value)?.action ?? [];
    if (!actions.length) return [];
    if (actions.includes("manage")) {
      return [{ ...area, level: "full", actions }];
    }
    const readOnly = actions.length === 1 && actions[0] === "read";
    return [{ ...area, level: readOnly ? "view" : "custom", actions }];
  });
