import { clx } from "@medusajs/ui";
import { useState, type CSSProperties, type FC } from "react";

type Props = {
  value: number;
  format?: (value: number) => string;
  className?: string;
};

type Change = { from: string; dir: 1 | -1; n: number };

/**
 * A live number whose changed digits cross-fade in place, rising when it goes
 * up and falling when it goes down: transitions.dev "Number subtle change",
 * for stats that refresh while the owner looks. The first render is plain.
 */
export const SubtleNumber: FC<Props> = ({
  value,
  format = String,
  className,
}) => {
  const text = format(value);
  const [last, setLast] = useState({ text, value });
  const [change, setChange] = useState<Change | null>(null);

  // Compare with the previous render while rendering, so the swap shows on
  // the same frame as the new number.
  if (last.text !== text) {
    setLast({ text, value });
    setChange({
      from: last.text,
      dir: value >= last.value ? 1 : -1,
      n: (change?.n ?? 0) + 1,
    });
  }

  const sameLength = change?.from.length === text.length;

  return (
    <span
      role="img"
      aria-label={text}
      className={clx("inline-flex items-baseline tabular-nums", className)}
      // SAFETY: a custom property is a valid style key; React's CSSProperties
      // type has no index for "--*" names.
      style={{ "--subtle-dir": change?.dir ?? 1 } as CSSProperties}
    >
      {change
        ? [...text].map((char, i) => {
            const old = sameLength ? change.from[i] : undefined;
            if (old === char) return char;
            return (
              <span
                key={`${change.n}-${i}`}
                data-slot
                className="relative inline-block"
              >
                {old !== undefined && (
                  <span
                    data-old
                    className="animate-subtle-out absolute inset-0 text-center"
                  >
                    {old}
                  </span>
                )}
                <span data-new className="animate-subtle-in inline-block">
                  {char}
                </span>
              </span>
            );
          })
        : text}
    </span>
  );
};
