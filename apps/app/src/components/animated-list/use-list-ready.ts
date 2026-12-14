import { useEffect, useState } from "react";

/**
 * False while a list first paints, true after: items that arrive later
 * (not the ones already there when the panel opened) may be tinted.
 */
export const useListReady = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
};
