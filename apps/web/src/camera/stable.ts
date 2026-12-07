// «Устойчивая метка»: предмет считается найденным, только когда детектор видит его с достаточной уверенностью
// непрерывно holdMs миллисекунд. Это убирает случайные подписи на одном кадре.

export interface Hit {
  label: string;
  score: number;
}

/** Если кадры не приходили дольше этого, отсчёт начинается заново. */
const MAX_GAP_MS = 300;

export function createStableTracker(opts: { holdMs: number; minScore: number }) {
  let label: string | null = null;
  let since = 0;
  let last = 0;
  return {
    /** Результат очередного кадра в момент t (мс). Возвращает метку, когда она продержалась holdMs. */
    push(t: number, hits: Hit[]): { label: string } | null {
      const best = hits.filter((h) => h.score >= opts.minScore).sort((a, b) => b.score - a.score)[0];
      if (!best) {
        label = null;
        return null;
      }
      if (best.label !== label || t - last > MAX_GAP_MS) {
        label = best.label;
        since = t;
      }
      last = t;
      return t - since >= opts.holdMs ? { label } : null;
    },
  };
}
