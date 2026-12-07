import { XMarkMini } from "@medusajs/icons";
import { Badge, clx } from "@medusajs/ui";
import { useState, type FC, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

/** A typed value only counts as an address once it has an @ and a dot. */
export const looksLikeEmail = (value: string) =>
  /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(value);

const SEPARATOR = /[\s,;]+/;

type EmailChipsInputProps = {
  id: string;
  value: string[];
  onChange: (emails: string[]) => void;
  placeholder?: string;
};

/**
 * Emails as chips: Enter, comma or space turns what was typed into a chip, a
 * pasted list splits into several, Backspace on an empty box drops the last.
 */
export const EmailChipsInput: FC<EmailChipsInputProps> = ({
  id,
  value,
  onChange,
  placeholder,
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");

  const add = (text: string) => {
    const parts = text.split(SEPARATOR).filter(Boolean);
    const fresh = parts.filter(
      (part) => looksLikeEmail(part) && !value.includes(part.toLowerCase()),
    );
    if (fresh.length) {
      onChange([...value, ...fresh.map((part) => part.toLowerCase())]);
    }
    // Keep what is not an address yet, so it can be fixed.
    return parts.filter((part) => !looksLikeEmail(part)).join(" ");
  };

  const handleChange = (text: string) => {
    // A separator ends an address: commit everything before the last one.
    if (SEPARATOR.test(text)) {
      const lastBreak = text.search(/[\s,;]+[^\s,;]*$/);
      const done = text.slice(0, lastBreak);
      const rest = text.slice(lastBreak).replace(SEPARATOR, "");
      const kept = add(done);
      setDraft(kept ? `${kept} ${rest}`.trim() : rest);
      return;
    }
    setDraft(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && draft.trim()) {
      event.preventDefault();
      setDraft(add(draft));
    }
    if (event.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div
      className={clx(
        "bg-ui-bg-field shadow-borders-base flex min-h-8 flex-wrap items-center gap-1 rounded-md px-2 py-1",
        "focus-within:shadow-borders-interactive-with-active",
      )}
    >
      {value.map((email) => (
        <Badge key={email} size="2xsmall" className="gap-x-0.5 pr-0.5">
          {email}
          <button
            type="button"
            aria-label={t("members.inviteMember.removeEmail", { email })}
            onClick={() => onChange(value.filter((item) => item !== email))}
            className="text-ui-fg-muted hover:text-ui-fg-base rounded-sm"
          >
            <XMarkMini />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        type="text"
        autoFocus
        value={draft}
        placeholder={value.length ? undefined : placeholder}
        onChange={(event) => handleChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => setDraft(add(draft))}
        className="txt-compact-small text-ui-fg-base placeholder:text-ui-fg-muted min-w-[120px] flex-1 bg-transparent py-0.5 outline-none"
      />
    </div>
  );
};
