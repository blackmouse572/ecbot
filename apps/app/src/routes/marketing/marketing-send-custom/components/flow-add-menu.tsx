import { Plus } from "@medusajs/icons";
import { Button, DropdownMenu } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_STEP_TYPES } from "../../constants";
import type { MarketingStepType } from "../../types";
import { FlowStepIcon } from "./flow-step-icon";

type FlowAddMenuProps = {
  /** A branch holds no branch of its own. */
  inBranch?: boolean;
  disabled?: boolean;
  onAdd: (type: MarketingStepType) => void;
};

/** "Thêm bước": picks the kind of step to add. */
export const FlowAddMenu: FC<FlowAddMenuProps> = ({
  inBranch,
  disabled,
  onAdd,
}) => {
  const { t } = useTranslation();

  const types = inBranch
    ? MARKETING_STEP_TYPES.filter((type) => type !== "IF_REPLIED")
    : MARKETING_STEP_TYPES;

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          size="small"
          variant={inBranch ? "transparent" : "secondary"}
          disabled={disabled}
          className="self-start"
        >
          <Plus />
          {t("marketing.custom.flow.add")}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="start">
        {types.map((type) => (
          <DropdownMenu.Item
            key={type}
            className="gap-x-2"
            onSelect={() => onAdd(type)}
          >
            <FlowStepIcon type={type} className="text-ui-fg-subtle" />
            {t(`marketing.custom.flow.type.${type}`)}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
