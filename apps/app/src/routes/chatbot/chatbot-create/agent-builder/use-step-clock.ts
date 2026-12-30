import { useEffect, useRef, useState } from "react";

/**
 * Times the learn steps as this screen sees them: how long each finished
 * step took and how long the current one has run. A step that finished
 * before the screen opened has no time. `current` -1 stops the clock.
 */
export function useStepClock(current: number) {
  const started = useRef<{ index: number; at: number } | null>(null);
  const [took, setTook] = useState<Record<number, number>>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const at = Date.now();
    const prev = started.current;
    // Only a step seen from its start gets a time.
    if (prev && current === prev.index + 1)
      setTook((t) => ({ ...t, [prev.index]: at - prev.at }));
    started.current = current >= 0 ? { index: current, at } : null;
    setNow(at);
  }, [current]);

  useEffect(() => {
    if (current < 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [current]);

  const elapsed = started.current ? Math.max(0, now - started.current.at) : 0;
  return { took, elapsed };
}
