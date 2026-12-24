import type { RoleGetResponseDto } from "@repo/client";
import { ROLE_AREAS } from "../role-create/constants";

type Permission = RoleGetResponseDto["permissions"][number];

export type AreaAccess = {
  key: string;
  labelKey: (typeof ROLE_AREAS)[number]["labelKey"];
  level: "full" | "view" | "custom" | "none";
  /** The granted actions, for a custom level (create and update, ...). */
  actions: Permission["action"];
};

/**
 * What a role lets its holder do in each workspace area, in the role form's
 * order: "full" (manage), "view" (read only) as the form sets them, "custom"
 * for any other mix (built-in roles grant read, create and update), or
 * "none". An area of two subjects (Kiến thức) reads their actions together.
 */
export const summarizePermissions = (permissions: Permission[]): AreaAccess[] =>
  ROLE_AREAS.map(({ key, labelKey, subjects }): AreaAccess => {
    const actions = [
      ...new Set(
        permissions
          .filter((p) => (subjects as readonly string[]).includes(p.subject))
          .flatMap((p) => p.action),
      ),
    ];
    const area = { key, labelKey, actions };
    if (!actions.length) return { ...area, level: "none" };
    if (actions.includes("manage")) return { ...area, level: "full" };
    const readOnly = actions.length === 1 && actions[0] === "read";
    return { ...area, level: readOnly ? "view" : "custom" };
  });
