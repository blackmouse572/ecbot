import { Label, RadioGroup } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { ROLE_ACCESS_LEVELS, ROLE_AREAS } from "../../constants";
import type { RoleFormData } from "../../schemas";

type Permission = RoleFormData["permissions"][number];
type AccessLevel = (typeof ROLE_ACCESS_LEVELS)[number]["value"];
type Area = (typeof ROLE_AREAS)[number];

interface PermissionsFieldProps {
  value: RoleFormData["permissions"];
  onChange?: (value: RoleFormData["permissions"]) => void;
}

// An area's subjects are saved at one level, so its first one tells it.
const accessOf = (value: Permission[], area: Area): AccessLevel => {
  const permission = value.find((p) => p.subject === area.subjects[0]);
  if (!permission) return "none";
  return permission.action.includes("manage") ? "full" : "view";
};

/** One row per area: no access, view only, or full access. */
export function PermissionsField({
  value = [],
  onChange,
}: PermissionsFieldProps) {
  const { t } = useTranslation();

  const setAccess = (area: Area, level: AccessLevel) => {
    const rest = value.filter((p) => !area.subjects.includes(p.subject));
    const action = ROLE_ACCESS_LEVELS.find((l) => l.value === level)!.action;

    onChange?.(
      action.length
        ? [
            ...rest,
            ...area.subjects.map((subject) => ({
              subject,
              action: [...action],
            })),
          ]
        : rest,
    );
  };

  return (
    <div className="divide-ui-border-base flex flex-col divide-y rounded-lg border">
      {ROLE_AREAS.map((area) => {
        const label = t(area.labelKey);

        return (
          <div
            key={area.key}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
          >
            <Label id={`access-${area.key}`} size="small" weight="plus">
              {label}
            </Label>
            <RadioGroup
              aria-label={label}
              value={accessOf(value, area)}
              onValueChange={(level) => setAccess(area, level as AccessLevel)}
              className="flex flex-wrap gap-x-4 gap-y-2"
            >
              {ROLE_ACCESS_LEVELS.map((level) => {
                const id = `access-${area.key}-${level.value}`;

                return (
                  <div key={level.value} className="flex items-center gap-x-2">
                    <RadioGroup.Item
                      id={id}
                      value={level.value}
                      aria-label={`${label}: ${t(level.labelKey)}`}
                    />
                    <Label htmlFor={id} size="small">
                      {t(level.labelKey)}
                    </Label>
                  </div>
                );
              })}
            </RadioGroup>
          </div>
        );
      })}
    </div>
  );
}
