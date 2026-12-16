import { useLayoutEffect } from 'react';
import type { ComponentPropsWithoutRef, RefObject } from 'react';

export function PromptInput({ inputRef, value, ...props }: Omit<ComponentPropsWithoutRef<'textarea'>, 'value'> & {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
}) {
  useLayoutEffect(() => {
    const input = inputRef.current;
    const box = input?.parentElement;
    if (!input || !box || CSS.supports('field-sizing', 'content')) return;
    function fit() {
      if (!input) return;
      input.style.height = 'auto';
      input.style.height = input.scrollHeight + 'px';
    }
    fit();
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      fit();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [inputRef, value]);

  return <textarea {...props} ref={inputRef} rows={1} maxLength={4000} value={value} />;
}
