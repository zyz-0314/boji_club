import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, GripVertical, X } from 'lucide-react';
import { cn } from '@/shared/cn';
import { useDismiss } from '@/shared/useDismiss';
import { useAnchoredPanel } from '@/shared/useAnchoredPanel';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** Include this option in the drag/keyboard ordering when `onReorder` is set. */
  reorderable?: boolean;
  /** Small outlined tag shown after the label. */
  badge?: string;
  /** Shows a remove button at the end of the row. */
  onRemove?: () => void;
}

interface SelectProps {
  value?: string;
  onChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
  wrapperClassName?: string;
  id?: string;
  /** Enables ordering of `reorderable` options; receives their new value order. */
  onReorder?: (values: string[]) => void;
  reorderLabel?: string;
  removeLabel?: string;
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  ariaLabel,
  size = 'md',
  className,
  wrapperClassName,
  id,
  onReorder,
  reorderLabel,
  removeLabel,
}: SelectProps) {
  const { t } = useTranslation();
  const [coarsePointer, setCoarsePointer] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  );
  useEffect(() => {
    const media = window.matchMedia('(pointer: coarse)');
    const onChange = () => setCoarsePointer(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [draggingValue, setDraggingValue] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ value: string; after: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const dismiss = useCallback(() => setOpen(false), []);
  useDismiss(open, [rootRef, panelRef], dismiss);
  const position = useAnchoredPanel(open, triggerRef, panelRef);

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const openMenu = () => {
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const commit = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange?.(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (index + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      commit(active);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const row = panelRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const sortableOptions = options.filter((option) => option.reorderable && !option.disabled);
  const canReorder = Boolean(onReorder) && sortableOptions.length > 1;

  const emitOrder = (next: SelectOption[]) => {
    onReorder?.(next.map((option) => option.value));
    setDraggingValue(null);
    setDropTarget(null);
  };

  const moveOption = (fromValue: string, toValue: string, after: boolean) => {
    const fromIndex = sortableOptions.findIndex((option) => option.value === fromValue);
    if (fromIndex < 0 || fromValue === toValue) return;
    const moved = sortableOptions[fromIndex];
    const rest = sortableOptions.filter((option) => option.value !== fromValue);
    const targetIndex = rest.findIndex((option) => option.value === toValue);
    if (targetIndex < 0) return;
    rest.splice(targetIndex + (after ? 1 : 0), 0, moved);
    emitOrder(rest);
  };

  const stepOption = (value: string, direction: 'up' | 'down') => {
    const index = sortableOptions.findIndex((option) => option.value === value);
    const neighbour = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || neighbour < 0 || neighbour >= sortableOptions.length) return;
    const next = [...sortableOptions];
    [next[index], next[neighbour]] = [next[neighbour], next[index]];
    emitOrder(next);
  };

  const onOptionDragOver = (event: ReactDragEvent<HTMLDivElement>, option: SelectOption) => {
    if (!draggingValue || !option.reorderable || option.value === draggingValue) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    setDropTarget({ value: option.value, after: event.clientY > rect.top + rect.height / 2 });
  };

  const onOptionDrop = (event: ReactDragEvent<HTMLDivElement>, option: SelectOption) => {
    if (!draggingValue) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    const from = draggingValue;
    setDraggingValue(null);
    setDropTarget(null);
    if (option.reorderable) moveOption(from, option.value, after);
  };

  return (
    <div ref={rootRef} className={cn('relative min-w-0', wrapperClassName)}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        data-open={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={cn(
          'picker-field flex items-center justify-between gap-2',
          size === 'sm' && 'h-7 min-w-[84px] px-1.5 text-[11.5px]',
          disabled && 'cursor-not-allowed bg-surface-2 text-text-3',
          className,
        )}
      >
        <span className={cn('truncate', !selected && 'text-text-3')}>
          {selected?.label ?? placeholder ?? ''}
        </span>
        <ChevronDown
          size={13}
          strokeWidth={1.8}
          className={cn(
            'shrink-0 text-text-3 transition-transform duration-150 ease-standard',
            open && 'rotate-180 text-text',
          )}
        />
      </button>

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
                    maxHeight: Math.min(248, position.maxHeight),
                  }
                : { top: 0, left: 0, visibility: 'hidden' }
            }
            className="pop-panel fixed z-[70] mt-0 w-max max-w-[min(280px,calc(100vw-16px))] overflow-y-auto"
          >
            {options.map((option, index) => {
              const dropSide =
                dropTarget?.value === option.value
                  ? dropTarget.after
                    ? 'after'
                    : 'before'
                  : null;
              return (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === selectedIndex}
                aria-disabled={option.disabled || undefined}
                data-index={index}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => commit(index)}
                onDragOver={(event) => onOptionDragOver(event, option)}
                onDrop={(event) => onOptionDrop(event, option)}
                className={cn(
                  'pop-option group',
                  draggingValue === option.value && 'opacity-50',
                  option.disabled
                    ? 'cursor-not-allowed text-text-3'
                    : index === selectedIndex
                      ? 'font-semibold text-text'
                      : index === active
                        ? 'bg-surface-hover text-text'
                        : 'text-text',
                )}
                style={
                  dropSide
                    ? {
                        boxShadow: `inset 0 ${dropSide === 'after' ? '-2px' : '2px'} 0 0 rgb(var(--accent-rgb))`,
                      }
                    : undefined
                }
              >
                {canReorder && option.reorderable && !coarsePointer && (
                  <button
                    type="button"
                    draggable
                    aria-label={reorderLabel}
                    title={reorderLabel}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      setDraggingValue(option.value);
                      if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', option.value);
                        const row = (event.currentTarget as HTMLElement).closest(
                          '[role="option"]',
                        );
                        if (row instanceof HTMLElement) {
                          event.dataTransfer.setDragImage(row, 16, row.offsetHeight / 2);
                        }
                      }
                    }}
                    onDragEnd={() => {
                      setDraggingValue(null);
                      setDropTarget(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                      event.preventDefault();
                      event.stopPropagation();
                      stepOption(option.value, event.key === 'ArrowUp' ? 'up' : 'down');
                    }}
                    className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center rounded text-text-3 opacity-40 transition-opacity hover:text-text focus:opacity-100 active:cursor-grabbing group-hover:opacity-100"
                  >
                    <GripVertical size={11} strokeWidth={2} />
                  </button>
                )}
                {canReorder && option.reorderable && coarsePointer && (
                  <span className="flex shrink-0 items-center">
                    <button
                      type="button"
                      aria-label={`${t('common.moveUp')} ${option.label}`}
                      title={t('common.moveUp')}
                      disabled={sortableOptions[0]?.value === option.value}
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        stepOption(option.value, 'up');
                      }}
                      className="flex h-11 w-8 items-center justify-center rounded text-text-2 hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ChevronUp size={14} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      aria-label={`${t('common.moveDown')} ${option.label}`}
                      title={t('common.moveDown')}
                      disabled={
                        sortableOptions[sortableOptions.length - 1]?.value === option.value
                      }
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        stepOption(option.value, 'down');
                      }}
                      className="flex h-11 w-8 items-center justify-center rounded text-text-2 hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ChevronDown size={14} strokeWidth={2} />
                    </button>
                  </span>
                )}
                <span
                  className={cn(
                    'h-1.5 w-1.5 shrink-0',
                    index === selectedIndex
                      ? option.disabled
                        ? 'bg-text-3'
                        : 'bg-text'
                      : 'bg-transparent',
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.badge && (
                  <span className="tag shrink-0 px-1 py-0 text-[11px] leading-4">{option.badge}</span>
                )}
                {option.onRemove && (
                  <button
                    type="button"
                    title={removeLabel}
                    aria-label={`${removeLabel ?? option.label} ${option.label}`}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      option.onRemove?.();
                    }}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-text-3 transition-colors hover:bg-surface-2 hover:text-danger"
                  >
                    <X size={11} strokeWidth={2} />
                  </button>
                )}
              </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
