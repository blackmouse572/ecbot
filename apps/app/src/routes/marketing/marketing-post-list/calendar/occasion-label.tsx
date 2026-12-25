import { useSetAtom } from "jotai";
import type { FC } from "react";
import { occasionsRailAtom } from "./state";

type Props = { name: string };

/** A holiday or shop date on its calendar day; it opens Dịp sắp tới. */
export const OccasionLabel: FC<Props> = ({ name }) => {
  const setOpen = useSetAtom(occasionsRailAtom);
  return (
    <button
      type="button"
      title={name}
      onClick={() => setOpen(true)}
      className="bg-ui-tag-orange-bg text-ui-tag-orange-text border-ui-tag-orange-border txt-compact-xsmall relative max-w-full truncate rounded-md border px-1.5 outline-none focus-visible:shadow-borders-focus"
    >
      {name}
    </button>
  );
};
