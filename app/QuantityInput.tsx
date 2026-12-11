"use client";

import { useState } from "react";

type QuantityInputProps = {
  value: number;
  onCommit: (value: number) => void;
  label: string;
  className?: string;
  disabled?: boolean;
};

export default function QuantityInput({
  value,
  onCommit,
  label,
  className,
  disabled,
}: QuantityInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      className={className}
      aria-label={label}
      disabled={disabled}
      value={draft ?? String(value)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.currentTarget.value.replace(/\D/g, ""))}
      onBlur={() => {
        setDraft(null);
        if (draft) {
          const next = Number(draft);
          if (Number.isSafeInteger(next) && next !== value) onCommit(next);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
