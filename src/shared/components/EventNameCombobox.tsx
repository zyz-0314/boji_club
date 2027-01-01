import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { TextInput } from '@/shared/components/Field';
import { useDismiss } from '@/shared/useDismiss';
import { useAnchoredPanel } from '@/shared/useAnchoredPanel';
import { cn } from '@/shared/cn';

interface EventNameComboboxProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder: string;
  ariaLabel: string;
  suggestionsLabel?: string;
  emptyText?: string;
}

export function EventNameCombobox({
  value,
  onChange,
  suggestions,
  placeholder,
  ariaLabel,
  suggestionsLabel,
  emptyText,
}: EventNameComboboxProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const dismiss = useCallback(() => setOpen(false), []);
  useDismiss(open, [rootRef, panelRef], dismiss);
  const position = useAnchoredPanel(open, anchorRef, panelRef);

  const query = value.trim().toLowerCase();
  const filtered = query
    ? suggestions.filter((name) => name.toLowerCase().includes(query))
    : suggestions;

  const commit = (name: string) => {
    onChange(name);
    setOpen(false);
    setActive(0);
  };

  return (
    <div ref={rootRef}>
      <div ref={anchorRef} className="relative">
        <TextInput
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) setOpen(true);
              else setActive((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (e.key === 'Enter' && open && filtered[active]) {
              e.preventDefault();
              commit(filtered[active]);
            } else if (e.key === 'Tab') {
              setOpen(false);
            }
          }}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          placeholder={placeholder}
          className="pr-8"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={suggestionsLabel ?? t('refereeEvents.showNameSuggestions')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen((prev) => !prev)}
          className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-text-3 transition-colors hover:text-text"
        >
          <ChevronDown
            size={14}
            strokeWidth={1.8}
            className={cn('transition-transform duration-150', open && 'rotate-180')}
          />
        </button>
      </div>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            style={
              position
                ? {
                    top: position.top,
                    left: position.left,
                    minWidth: position.minWidth,
                    maxHeight: Math.min(200, position.maxHeight),
                  }
                : { top: 0, left: 0, visibility: 'hidden' }
            }
            className="pop-panel fixed z-[70] mt-0 w-max max-w-[min(420px,calc(100vw-16px))] overflow-y-auto"
          >
            {filtered.length === 0 ? (
              <div className="px-2.5 py-2 text-[11.5px] text-text-3">
                {emptyText ?? t('refereeEvents.noNameSuggestions')}
              </div>
            ) : (
              filtered.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  role="option"
                  aria-selected={name === value}
                  data-index={index}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => commit(name)}
                  className={cn(
                    'pop-option w-full text-left',
                    index === active && 'bg-surface-hover text-text',
                    name === value && 'font-semibold text-text',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                </button>
              ))
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
