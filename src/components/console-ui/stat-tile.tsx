import React from 'react';
import type { LoadState } from '../../lib/load-state';

/** One figure in a stats row. It shows a number only when it loaded: loading shows a placeholder, and a failed
 *  load shows "—" and says so, so a failure never reads as 0. A failed refresh keeps the last figure, marked old. */
export function StatTile({ label, value, sub, state, valueClassName = 'text-[#1A1715]' }: {
  label: string;
  value: number | string | null | undefined;
  sub: string;
  state: LoadState;
  valueClassName?: string;
}) {
  const known = (state === 'ready' || state === 'stale') && value != null;
  const failed = state === 'failed';
  return (
    <div className={`rounded-2xl border bg-white px-4 py-3.5 ${failed ? 'border-rose-200 bg-rose-50/60' : 'border-[#E2DED8]'}`}>
      <dt className="text-xs text-[#7A736B]">{label}</dt>
      {state === 'loading' ? (
        <dd className="mt-2 h-6 w-14 animate-pulse rounded bg-[#EFECE6]" aria-label="Loading" />
      ) : known ? (
        <dd className={`mt-1 font-display text-2xl font-extrabold ${valueClassName}`}>{typeof value === 'number' ? value.toLocaleString() : value}</dd>
      ) : failed ? (
        <dd className="mt-1 font-display text-2xl font-extrabold text-rose-700" aria-label="Not loaded">—</dd>
      ) : (
        <dd className="mt-1 font-display text-2xl font-extrabold text-[#7A736B]" aria-label="Not reported">—</dd>
      )}
      <div className={`mt-0.5 text-[11px] ${failed ? 'font-semibold text-rose-700' : 'text-[#5C5650]'}`}>
        {failed ? 'Couldn’t load. This is not a 0.' : state === 'stale' ? (known ? 'Last loaded figure; refresh failed' : 'Not reported; refresh failed') : sub}
      </div>
    </div>
  );
}
