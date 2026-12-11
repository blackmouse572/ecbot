import { RadioGroup, Text, clx } from "@medusajs/ui";
import type { ComponentPropsWithoutRef, FC, ReactNode } from "react";

export type OnboardChoice = {
  value: string;
  label: string;
  icon?: ReactNode;
};

// The rest (id, aria-*) comes from Form.Control and lands on the group.
type Props = Omit<
  ComponentPropsWithoutRef<typeof RadioGroup>,
  "value" | "onValueChange" | "children"
> & {
  choices: OnboardChoice[];
  value?: string;
  onValueChange: (value: string) => void;
};

/** The sign-up's pick-one tiles: a radio, an optional icon and a label. */
export const OnboardChoiceGroup: FC<Props> = ({
  choices,
  value,
  onValueChange,
  className,
  ...rest
}) => (
  <RadioGroup
    {...rest}
    className={clx("grid grid-cols-1 gap-2 sm:grid-cols-2", className)}
    value={value ?? ""}
    onValueChange={onValueChange}
  >
    {choices.map((choice) => (
      <label
        key={choice.value}
        className="shadow-borders-base bg-ui-bg-base hover:bg-ui-bg-base-hover has-[[data-state=checked]]:shadow-borders-interactive-with-active flex cursor-pointer items-center gap-x-3 rounded-lg px-3 py-2.5 transition-[color,background-color,box-shadow]"
      >
        <RadioGroup.Item value={choice.value} />
        {choice.icon && (
          <span className="text-ui-fg-subtle flex shrink-0">{choice.icon}</span>
        )}
        <Text size="small" weight="plus" leading="compact">
          {choice.label}
        </Text>
      </label>
    ))}
  </RadioGroup>
);
