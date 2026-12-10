"use client";

import { useState } from "react";
import { bp, parseAmount } from "@/lib/format";

const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base disabled:opacity-40";

/** "1억 4,240만"처럼 억·만으로 넣는 BP 입력. 비우면 null. */
export function BpInput({ label, initial = "", onChange, disabled, placeholder = "예: 1억 4,240만" }: {
  label: React.ReactNode;
  initial?: string;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(initial);
  const v = parseAmount(text);
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <input
        type="text"
        inputMode="text"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseAmount(e.target.value));
        }}
        aria-invalid={text !== "" && v === null}
        className={inputCls}
      />
      <span className="block text-[15px] text-muted" aria-live="polite">
        {text === "" ? "억·만 단위로 넣을 수 있어요." : v === null ? "숫자와 억·만·조만 써 주세요. 예: 3억 5,000만" : `= ${bp(v)}`}
      </span>
    </label>
  );
}
