import { TERMS, type TermName } from "@/lib/terms";

/** 용어에 마우스를 올리거나 키보드로 포커스하면 한 줄 설명이 나온다. */
export function Term({ name, children }: { name: TermName; children?: React.ReactNode }) {
  return (
    <span className="term" tabIndex={0}>
      {children ?? name}
      <span className="tip" role="tooltip">
        {TERMS[name]}
      </span>
    </span>
  );
}
