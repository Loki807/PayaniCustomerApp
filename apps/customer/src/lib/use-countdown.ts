import { useEffect, useState } from 'react';

function secondsUntil(deadline: number | null): number {
  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

/** Seconds left until the deadline (ms since epoch), ticking once a second; 0 once passed. */
export function useCountdown(deadline: number | null): number {
  const [state, setState] = useState(() => ({ deadline, secondsLeft: secondsUntil(deadline) }));

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const next = secondsUntil(deadline);
      setState({ deadline, secondsLeft: next });
      if (next === 0) clearInterval(timer);
    };
    // The first tick runs at once so a new deadline shows straight away.
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [deadline]);

  if (state.deadline !== deadline) {
    // Until the first tick for a new deadline, show nothing rather than the old count.
    return deadline === null ? 0 : secondsUntil(deadline);
  }
  return state.secondsLeft;
}
