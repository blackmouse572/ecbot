import { RadioGroup, Text } from "@medusajs/ui";
import type { FC } from "react";
import type { MergeSide } from "../../types";

interface Props {
  label: string;
  value: MergeSide;
  onChange: (side: MergeSide) => void;
  options: { side: MergeSide; value: string; source: string }[];
}

/** One differing field: a choice box per profile, the kept one preselected. */
export const FieldChoice: FC<Props> = ({ label, value, onChange, options }) => (
  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[160px_minmax(0,1fr)]">
    <Text size="small" weight="plus" className="text-ui-fg-subtle pt-3">
      {label}
    </Text>
    <RadioGroup
      value={value}
      onValueChange={(side) => onChange(side as MergeSide)}
      aria-label={label}
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
    >
      {options.map((option) => (
        <RadioGroup.ChoiceBox
          key={option.side}
          value={option.side}
          label={option.value}
          description={option.source}
          className="transition-shadow duration-150 ease-out"
        />
      ))}
    </RadioGroup>
  </div>
);
