import type { ComponentType } from "react";

// Enterprise overlay: one `help-menu-item.tsx` per enterprise module,
// default-exporting a `DropdownMenu.Item` for the topbar's help menu. With no
// overlay the glob is `{}` and nothing renders.
const modules = import.meta.glob<{ default: ComponentType }>(
  "../ee/**/help-menu-item.tsx",
  { eager: true },
);

// An enterprise build that materialised no help item means the overlay was
// not linked or still ships the old user-menu-item path: fail the boot rather
// than silently dropping the menu entry.
if (
  import.meta.env.VITE_ECCHO_EDITION === "enterprise" &&
  Object.keys(modules).length === 0
) {
  throw new Error(
    "VITE_ECCHO_EDITION=enterprise but apps/app/src/ee/**/help-menu-item.tsx matched nothing — the overlay was not materialised",
  );
}

// Built once at module load; callers must not mutate the returned array.
const items: ComponentType[] = Object.keys(modules)
  .sort()
  .map((key) => modules[key].default);

export function enterpriseHelpMenuItems(): ComponentType[] {
  return items;
}
