import { useRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardPaste, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/shared/cn';

interface SecretInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  onValueChange: (value: string) => void;
}

// Stays a plain type="text" field with no password markers: type="password" and
// -webkit-text-security both make mobile keyboards switch to a secure keyboard,
// which disables clipboard paste and screenshots. Masking is a visual overlay only.
export function SecretInput({ value, onValueChange, className, ...props }: SecretInputProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [pasteFailed, setPasteFailed] = useState(false);

  const handlePaste = async () => {
    setPasteFailed(false);
    try {
      const text = await navigator.clipboard.readText();
      const clean = text.trim();
      if (clean) {
        onValueChange(clean);
        setRevealed(false);
      }
    } catch {
      setPasteFailed(true);
      inputRef.current?.focus();
    }
  };

  const iconButton =
    'flex h-7 w-7 items-center justify-center rounded-[2px] text-text-3 transition-colors duration-150 ease-standard hover:bg-surface-2 hover:text-text';

  return (
    <div className="min-w-0">
      <div className="relative">
        <input
          {...props}
          ref={inputRef}
          type="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className={cn(
            'input pr-[68px]',
            !revealed && 'caret-text text-transparent selection:text-transparent',
            className,
          )}
        />
        {!revealed && value && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 right-[68px] flex select-none items-center overflow-hidden whitespace-nowrap pl-2.5 text-[13px] tracking-[0.1em] text-text"
          >
            {'•'.repeat(value.length)}
          </span>
        )}
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          <button
            type="button"
            className={iconButton}
            aria-label={t('common.paste')}
            title={t('common.paste')}
            onClick={(e) => {
              e.preventDefault();
              void handlePaste();
            }}
          >
            <ClipboardPaste size={14} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className={iconButton}
            aria-label={revealed ? t('common.hideSecret') : t('common.showSecret')}
            title={revealed ? t('common.hideSecret') : t('common.showSecret')}
            onClick={(e) => {
              e.preventDefault();
              setRevealed((v) => !v);
            }}
          >
            {revealed ? <EyeOff size={14} strokeWidth={1.8} /> : <Eye size={14} strokeWidth={1.8} />}
          </button>
        </div>
      </div>
      {pasteFailed && (
        <span role="status" className="mt-1 block text-[11px] text-danger">
          {t('common.pasteFailed')}
        </span>
      )}
    </div>
  );
}
