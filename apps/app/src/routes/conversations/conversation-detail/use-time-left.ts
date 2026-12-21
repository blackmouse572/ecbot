import { useEffect, useState } from "react";

/** Milliseconds left until `deadline`, refreshed every second; 0 without one. */
export function useTimeLeft(deadline: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === undefined) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [deadline]);

  return deadline === undefined ? 0 : Math.max(0, deadline - now);
}
