'use client';

import React from 'react';
import type { BlueprintItem } from '../../lib/staff-portal-api';
import { factsOf, showMarks } from '../../lib/patterns';

/** One saved pattern as a table: subject, questions, marks for each, marks. The last row adds them up. */
export function PatternTable({ blueprint, nameOf }: { blueprint: BlueprintItem; nameOf: (subjectCode: string) => string }) {
  const f = factsOf(blueprint);
  const bank = blueprint.approved_by_subject;
  return (
    <>
      <table className="w-full text-sm">
        <caption className="sr-only">Questions and marks of {blueprint.name}</caption>
        <thead>
          <tr className="border-b border-[#E2DED8] text-left text-xs text-[#5C5650]">
            <th scope="col" className="py-2 pr-2 font-semibold">Subject</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Questions</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Marks each</th>
            <th scope="col" className="py-2 pl-2 text-right font-semibold">Marks</th>
          </tr>
        </thead>
        <tbody>
          {f.rows.map((r) => (
            <tr key={r.subjectCode} className="border-b border-[#F0EDE8]">
              <th scope="row" className="py-2 pr-2 text-left font-medium text-[#1A1715]">
                {nameOf(r.subjectCode)}
                {bank && (bank[r.subjectCode] ?? 0) < r.count && (
                  <span className="block text-xs font-normal text-rose-700">Only {bank[r.subjectCode] ?? 0} approved questions in the bank</span>
                )}
              </th>
              <td className="px-2 py-2 text-right tabular-nums">{r.count}</td>
              <td className="px-2 py-2 text-right tabular-nums">{showMarks(r.marksEach)}</td>
              <td className="py-2 pl-2 text-right tabular-nums">{showMarks(r.marks)}</td>
            </tr>
          ))}
          {f.parts.map((p) => (
            <tr key={p.type} className="border-b border-[#F0EDE8]">
              <th scope="row" className="py-2 pr-2 text-left font-medium text-[#1A1715]">{partName(p.type)}</th>
              <td className="px-2 py-2 text-right tabular-nums">{p.count || '–'}</td>
              <td className="px-2 py-2 text-right">–</td>
              <td className="py-2 pl-2 text-right tabular-nums">{showMarks(p.marks ?? null)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold text-[#1A1715]">
            <th scope="row" className="py-2 pr-2 text-left">Whole paper</th>
            <td className="px-2 py-2 text-right tabular-nums">{f.questions}</td>
            <td />
            <td className="py-2 pl-2 text-right tabular-nums">{showMarks(f.marks)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-[#5C5650]">{f.rules.join(' · ')}</p>
      {f.marks == null && <p className="mt-1 text-xs text-[#C2410C]">Marks are missing. Press Edit to fill them in.</p>}
    </>
  );
}

/** 'written_essay' as staff would write it. */
export const partName = (type: string) => { const t = type.replace(/_/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
