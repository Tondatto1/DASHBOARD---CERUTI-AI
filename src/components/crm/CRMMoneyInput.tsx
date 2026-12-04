import { useLayoutEffect, useRef, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { deleteCrmBrlDigit, maskCrmBrlInput, maskCrmBrlPrecisionInput } from "../../dashboard/crm/money";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onValueChange: (value: string) => void;
  preservePrecision?: boolean;
};

export function CRMMoneyInput({ value, onValueChange, preservePrecision = false, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const nextCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (nextCaret.current === null || document.activeElement !== ref.current) return;
    ref.current?.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  }, [value]);

  const removeDigit = (event: KeyboardEvent<HTMLInputElement>) => {
    if (preservePrecision) return;
    if (event.key !== "Backspace" && event.key !== "Delete") return;
    const input = event.currentTarget;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    if (start !== end) return;
    event.preventDefault();
    const result = deleteCrmBrlDigit(value, start, event.key);
    nextCaret.current = result.caret;
    onValueChange(result.value);
  };

  return <input {...props} ref={ref} inputMode="numeric" value={value} onKeyDown={removeDigit} onChange={(event) => {
    const result = (preservePrecision ? maskCrmBrlPrecisionInput : maskCrmBrlInput)(event.target.value, event.target.selectionStart ?? event.target.value.length);
    nextCaret.current = result.caret;
    onValueChange(result.value);
  }} />;
}
