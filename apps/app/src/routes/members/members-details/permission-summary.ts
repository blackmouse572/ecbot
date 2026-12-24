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

type Grant = { subject: string; action: readonly string[] };

const actionsOf = (
  permissions: readonly Grant[],
  subjects: readonly string[],
) => [
  ...new Set(
    permissions
      .filter((p) => subjects.includes(p.subject))
      .flatMap((p) => p.action),
  ),
];

/**
 * One area's level: "full" (manage), "view" (read only) as the role form sets
 * them, "custom" for any other mix (built-in roles grant read, create and
 * update), or "none". The form saves the two parts of Kiến thức together, so
 * an old role that set them apart is "custom" too.
 */
export const accessLevelOf = (
  permissions: readonly Grant[],
  subjects: readonly string[],
): AreaAccess["level"] => {
  const perSubject = subjects.map((subject) =>
    actionsOf(permissions, [subject]).sort().join(),
  );
  const actions = actionsOf(permissions, subjects);

  if (!actions.length) return "none";

  if (new Set(perSubject).size > 1) return "custom";

  if (actions.includes("manage")) return "full";

  return actions.length === 1 && actions[0] === "read" ? "view" : "custom";
};

/** What a role lets its holder do in each workspace area, in the form's order. */
export const summarizePermissions = (permissions: Permission[]): AreaAccess[] =>
  ROLE_AREAS.map(({ key, labelKey, subjects }) => ({
    key,
    labelKey,
    level: accessLevelOf(permissions, subjects),
    actions: actionsOf(permissions, subjects) as Permission["action"],
  }));
