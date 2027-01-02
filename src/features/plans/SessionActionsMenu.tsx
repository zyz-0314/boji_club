import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Circle, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/shared/cn';
import { useAnchoredPanel } from '@/shared/useAnchoredPanel';
import { useDismiss } from '@/shared/useDismiss';

const ACTIONS = [
  { value: 'skip', label: 'plans.sessionSkip', Icon: Circle },
  { value: 'move', label: 'plans.sessionReschedule', Icon: CalendarClock },
  { value: 'edit', label: 'plans.editSession', Icon: Pencil },
  { value: 'delete', label: 'plans.deleteSession', Icon: Trash2 },
] as const;

export type SessionAction = (typeof ACTIONS)[number]['value'];

export function SessionActionsMenu({
  title,
  onAction,
}: {
  title: string;
  onAction: (action: SessionAction) => void;
}) {
  const { t } = useTranslation();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const initialIndex = useRef(0);
  const position = useAnchoredPanel(open, triggerRef, panelRef);
  const placed = open && position !== null;

  const dismiss = useCallback(() => {
    if (panelRef.current?.contains(document.activeElement)) {
      triggerRef.current?.focus({ preventScroll: true });
    }
    setOpen(false);
  }, []);
  useDismiss(open, [triggerRef, panelRef], dismiss);

  useLayoutEffect(() => {
    if (placed) panelRef.current?.querySelectorAll('button')[initialIndex.current]?.focus();
  }, [placed]);

  function handleMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      dismiss();
      return;
    }

    const items = Array.from(event.currentTarget.querySelectorAll('button'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % items.length; break;
      case 'ArrowUp': next = (index + items.length - 1) % items.length; break;
      case 'Home': next = 0; break;
      case 'End': next = items.length - 1; break;
      default: return;
    }
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-description={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="btn-ghost min-h-11 min-w-11 shrink-0 gap-1 px-1.5 text-[12px] md:min-h-8"
        onClick={() => {
          initialIndex.current = 0;
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
          event.preventDefault();
          initialIndex.current = event.key === 'ArrowUp' ? ACTIONS.length - 1 : 0;
          setOpen(true);
        }}
      >
        <Ellipsis size={16} aria-hidden="true" />
        {t('common.more')}
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          id={menuId}
          role="menu"
          aria-label={title}
          className="pop-panel fixed z-[70] mt-0 w-40 max-w-[calc(100vw-16px)] overflow-y-auto"
          style={position
            ? { top: position.top, left: position.left, maxHeight: position.maxHeight }
            : { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={handleMenuKeys}
        >
          {ACTIONS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={cn(
                'pop-option h-11 w-full text-left hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-offset-[-2px] md:h-8',
                value === 'delete' && 'border-t border-border-soft text-danger',
              )}
              onClick={() => {
                dismiss();
                onAction(value);
              }}
            >
              <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
