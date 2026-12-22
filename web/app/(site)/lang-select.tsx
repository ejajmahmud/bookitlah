"use client";

export function LangSelect({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  return (
    <select name="lang" defaultValue={value} aria-label="Language" className="bk-input !w-auto !py-1.5 text-xs" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
