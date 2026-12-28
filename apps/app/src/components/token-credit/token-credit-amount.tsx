import NumberFlow from "@number-flow/react";
import { useEffect, useState, type FC } from "react";
import { useTranslation } from "react-i18next";

/** "+5.000.000 token", counting up from zero as the dialog opens. */
export const TokenCreditAmount: FC<{ amount: number }> = ({ amount }) => {
  const { t, i18n } = useTranslation();
  const [value, setValue] = useState(0);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setValue(amount));
    return () => cancelAnimationFrame(frame);
  }, [amount]);

  return (
    <div className="flex items-baseline justify-center gap-x-1.5">
      <NumberFlow
        value={value}
        locales={i18n.language}
        format={{ signDisplay: "always" }}
        className="text-ui-tag-green-text text-[44px] leading-[52px] font-medium tracking-tight tabular-nums"
      />
      <span className="txt-compact-small-plus text-ui-fg-subtle">
        {t("tokenCredit.unit")}
      </span>
    </div>
  );
};
