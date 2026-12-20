import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Copies text and reports it as copied for a moment, so a button can confirm
 * the copy itself. Adapted from ReUI's `use-copy-to-clipboard`, which leaves
 * its timer running after unmount and logs a refused copy as an error.
 */
export function useCopyToClipboard({
  timeout = 1500,
  onCopy,
}: {
  /** How long it reads as copied, in ms. 0 keeps it copied. */
  timeout?: number;
  onCopy?: () => void;
} = {}) {
  const [isCopied, setIsCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copyToClipboard = useCallback(
    async (value: string) => {
      if (!value || !navigator.clipboard?.writeText) return;

      try {
        await navigator.clipboard.writeText(value);
      } catch {
        // Refused (no permission, not focused): leave the button as it was.
        return;
      }

      setIsCopied(true);
      onCopy?.();
      clearTimeout(timer.current);
      if (timeout !== 0) {
        timer.current = setTimeout(() => setIsCopied(false), timeout);
      }
    },
    [onCopy, timeout],
  );

  return { isCopied, copyToClipboard };
}
