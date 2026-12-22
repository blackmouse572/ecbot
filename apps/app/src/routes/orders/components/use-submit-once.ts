import { useRef } from "react";

/**
 * Ignores a second submit while the first is still running. Saving an order
 * first creates any new product group, and a second click (or ⌘+Enter) in
 * that gap would otherwise send the order twice.
 */
export const useSubmitOnce = <TEvent>(
  submit: (event?: TEvent) => Promise<void>,
) => {
  const running = useRef(false);

  return async (event?: TEvent) => {
    if (running.current) return;

    running.current = true;

    try {
      await submit(event);
    } finally {
      running.current = false;
    }
  };
};
