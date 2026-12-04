import type { ComponentType } from "react";

// Enterprise overlay: one `user-menu-item.tsx` per enterprise module,
// default-exporting a `DropdownMenu.Item` for the sidebar's user menu (shown
// under Documentation). With no overlay the glob is `{}` and nothing renders.
const modules = import.meta.glob<{ default: ComponentType }>(
  "../ee/**/user-menu-item.tsx",
  { eager: true },
);

// Built once at module load; callers must not mutate the returned array.
const items: ComponentType[] = Object.keys(modules)
  .sort()
  .map((key) => modules[key].default);

export function enterpriseUserMenuItems(): ComponentType[] {
  return items;
}
