import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { cn } from '@/shared/cn';

interface FieldWrapperProps {
  label: string;
  hint?: string;
  optional?: boolean;
  optionalLabel?: string;
  children: ReactNode;
  className?: string;
}

export function Field({
  label,
  hint,
  optional,
  optionalLabel,
  children,
  className,
}: FieldWrapperProps) {
  return (
    <div className={cn('min-w-0', className)}>
      <label className="block">
        <span className="field-label">
          {label}
          {optional && optionalLabel && (
            <span className="ml-1.5 normal-case tracking-normal text-text-3">
              {/[一-鿿]/.test(optionalLabel) ? `（${optionalLabel}）` : `(${optionalLabel})`}
            </span>
          )}
        </span>
        {children}
      </label>
      {hint && <p className="mt-1 text-[11px] text-text-3">{hint}</p>}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn('input', props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn('input min-h-[88px] resize-y py-2', props.className)} />;
}
