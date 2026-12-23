'use client';

import React from 'react';

const BOX = 'mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747] disabled:bg-[#F7F5F2] disabled:text-[#7A736B]';

/** Every field says what it is above the box: a placeholder is gone as soon as there is a value. */
export function Field({ label, hint, className = '', ...input }: { label: string; hint?: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block text-xs font-semibold text-[#3B3632] ${className}`}>
      {label}
      <input {...input} className={BOX} />
      {hint && <span className="mt-1 block font-normal leading-relaxed text-[#7A736B]">{hint}</span>}
    </label>
  );
}

export function Choice({ label, className = '', children, ...select }: { label: string; className?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={`block text-xs font-semibold text-[#3B3632] ${className}`}>
      {label}
      <select {...select} className={BOX}>
        {children}
      </select>
    </label>
  );
}

export const CELL = 'h-10 w-full rounded-lg border border-[#E2DED8] bg-white px-2 text-sm text-[#1A1715] outline-none focus:border-[#542747]';
