import type { ComponentType } from "react";

// Enterprise overlay: one `help-menu-item.tsx` per enterprise module,
// default-exporting a `DropdownMenu.Item` for the topbar's help menu. With no
// overlay the glob is `{}` and nothing renders.
const modules = import.meta.glob<{ default: ComponentType }>(
  "../ee/**/help-menu-item.tsx",
  { eager: true },
);

// Built once at module load; callers must not mutate the returned array.
const items: ComponentType[] = Object.keys(modules)
  .sort()
  .map((key) => modules[key].default);

export function enterpriseHelpMenuItems(): ComponentType[] {
  return items;
}
