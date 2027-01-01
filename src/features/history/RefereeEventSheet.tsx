import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import type { Activity } from '@/core/models/activity';
import type {
  RefereeEvent,
  RefereeEventDraft,
  RefereeEventFormat,
} from '@/core/refereeEvents/types';
import { REFEREE_EVENT_FORMATS } from '@/core/refereeEvents/types';
import {
  dateKeyFromIso,
  refereeFormatOf,
  refereeMatchDisplay,
  refereeMatchFeeWarning,
  refereeMatchupLabel,
} from '@/core/refereeEvents/calc';
import { indexRefereeEventsByActivity, saveRefereeEvent } from '@/core/refereeEvents/store';
import {
  renameLinkedEventActivities,
  renameSavedEventActivities,
} from '@/core/dev/savedActivities';
import { renameRaceShortcut } from '@/core/dev/raceShortcuts';
import { Chip } from '@/shared/components/Chip';
import { DatePicker } from '@/shared/components/DatePicker';
import { EventNameCombobox } from '@/shared/components/EventNameCombobox';
import { Field, TextInput } from '@/shared/components/Field';
import { Sheet } from '@/shared/components/Sheet';

interface RefereeEventSheetProps {
  event?: RefereeEvent;
  presetActivityId?: string;
  activities: Activity[];
  events: RefereeEvent[];
  onClose: () => void;
  onSaved: () => void;
}

function feeInput(value: number | undefined): string {
  return value == null ? '' : String(value);
}

function parseAmount(input: string): number | undefined | null {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function splitVenues(raw: string): string[] {
  return raw.split(/[,，、;\n]+/).map((part) => part.trim()).filter(Boolean);
}

export function RefereeEventSheet({
  event,
  presetActivityId,
  activities,
  events,
  onClose,
  onSaved,
}: RefereeEventSheetProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(event?.name ?? '');
  const [venues, setVenues] = useState<string[]>(() => event?.venues ?? []);
  const [venueInput, setVenueInput] = useState('');
  const [startDate, setStartDate] = useState(event?.startDate ?? '');
  const [endDate, setEndDate] = useState(event?.endDate ?? '');
  const [format, setFormat] = useState<RefereeEventFormat>(event?.format ?? '11v11');
  const [singleFee, setSingleFee] = useState(feeInput(event?.fees.single));
  const [mainFee, setMainFee] = useState(feeInput(event?.fees.main));
  const [assistantFee, setAssistantFee] = useState(feeInput(event?.fees.assistant));
  const [fourthFee, setFourthFee] = useState(feeInput(event?.fees.fourth));
  const [manualTotal, setManualTotal] = useState(feeInput(event?.manualTotal));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(event?.activityIds ?? (presetActivityId ? [presetActivityId] : [])),
  );
  const [error, setError] = useState<string | null>(null);

  const refereeActivities = useMemo(
    () =>
      activities
        .filter((activity) => activity.sport === 'referee' && activity.kind === 'race' && !activity.deletedAt)
        .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)),
    [activities],
  );

  const linkedEvents = useMemo(() => indexRefereeEventsByActivity(events), [events]);
  const warnings = useMemo(() => {
    let roleMismatchCount = 0;
    let formatMismatchCount = 0;
    for (const activity of refereeActivities) {
      if (!selectedIds.has(activity.id) || activity.sportData.sport !== 'referee') continue;
      const warning = refereeMatchFeeWarning(format, refereeFormatOf(activity), activity.sportData.data.role);
      if (warning === 'roleMismatchWarning') roleMismatchCount += 1;
      if (warning === 'formatMismatchWarning') formatMismatchCount += 1;
    }
    return { roleMismatchCount, formatMismatchCount };
  }, [format, refereeActivities, selectedIds]);

  const nameSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const activity of activities) {
      if (activity.kind !== 'race' || activity.sport !== 'referee') continue;
      const eventName = refereeMatchDisplay(activity, linkedEvents.get(activity.id)?.name).eventName;
      if (eventName) names.add(eventName);
    }
    for (const entry of events) {
      if (entry.id === event?.id) continue;
      const entryName = entry.name.trim();
      if (entryName) names.add(entryName);
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [activities, events, event?.id, linkedEvents]);

  const availableVenues = useMemo(() => {
    const names = new Set<string>();
    for (const activity of activities) {
      if (activity.sport !== 'referee') continue;
      const name = activity.locationName?.trim();
      if (name) names.add(name);
    }
    for (const entry of events) {
      for (const venue of entry.venues ?? []) {
        const trimmed = venue.trim();
        if (trimmed) names.add(trimmed);
      }
    }
    return [...names]
      .filter((name) => !venues.includes(name))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [activities, events, venues]);

  function addVenues(raw: string) {
    setVenues((prev) => [...new Set([...prev, ...splitVenues(raw)])]);
    setVenueInput('');
  }

  function toggleActivity(activityId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(activityId)) next.delete(activityId);
      else next.add(activityId);
      return next;
    });
  }

  function handleSave() {
    if (!name.trim()) {
      setError(t('refereeEvents.errorName'));
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError(t('refereeEvents.errorDates'));
      return;
    }
    const single = parseAmount(singleFee);
    const main = parseAmount(mainFee);
    const assistant = parseAmount(assistantFee);
    const fourth = parseAmount(fourthFee);
    if (format === '5v5') {
      if (single === null) {
        setError(t('refereeEvents.errorFee'));
        return;
      }
    } else if (main === null || assistant === null || fourth === null) {
      setError(t('refereeEvents.errorFee'));
      return;
    }
    const manual = parseAmount(manualTotal);
    if (manual === null) {
      setError(t('refereeEvents.errorTotal'));
      return;
    }
    const fees =
      format === '5v5'
        ? { ...(single != null ? { single } : {}) }
        : {
            ...(main != null ? { main } : {}),
            ...(assistant != null ? { assistant } : {}),
            ...(fourth != null ? { fourth } : {}),
          };
    const draft: RefereeEventDraft = {
      ...(event ? { id: event.id } : {}),
      name: name.trim(),
      venues: [...new Set([...venues, ...splitVenues(venueInput)])],
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      format,
      fees,
      activityIds: [...selectedIds],
      ...(manual != null ? { manualTotal: manual } : {}),
    };
    const savedEvent = saveRefereeEvent(draft);
    if (event) {
      renameLinkedEventActivities(savedEvent.activityIds, savedEvent.name);
      if (event.name.trim() !== savedEvent.name) {
        renameSavedEventActivities('referee', event.name, savedEvent.name);
        renameRaceShortcut('referee', 'events', event.name, savedEvent.name);
      }
    }
    onSaved();
    setError(null);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={event ? t('refereeEvents.editEvent') : t('refereeEvents.newEvent')}
      footer={
        <div className="space-y-1.5">
          <div aria-live="polite" className="text-[11.5px] text-alert-text">
            {warnings.roleMismatchCount > 0 && (
              <p>{t('refereeEvents.roleMismatchCount', { count: warnings.roleMismatchCount })}</p>
            )}
            {warnings.formatMismatchCount > 0 && (
              <p>{t('refereeEvents.formatMismatchCount', { count: warnings.formatMismatchCount })}</p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn-primary" onClick={handleSave}>
              {t('common.save')}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('refereeEvents.eventName')} className="sm:col-span-2">
          <EventNameCombobox
            value={name}
            onChange={setName}
            suggestions={nameSuggestions}
            placeholder={t('refereeEvents.namePlaceholder')}
            ariaLabel={t('refereeEvents.eventName')}
          />
        </Field>

        <Field
          label={t('refereeEvents.venue')}
          optional
          optionalLabel={t('common.optional')}
          className="sm:col-span-2"
        >
          <div className="space-y-1.5">
            {venues.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {venues.map((venue) => (
                  <span key={venue} className="tag gap-1 pr-1">
                    {venue}
                    <button
                      type="button"
                      aria-label={`${t('common.delete')} ${venue}`}
                      onClick={() => setVenues((prev) => prev.filter((item) => item !== venue))}
                      className="flex h-3.5 w-3.5 items-center justify-center rounded text-text-3 transition-colors hover:text-danger"
                    >
                      <X size={10} strokeWidth={2} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <TextInput
                value={venueInput}
                onChange={(e) => setVenueInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addVenues(venueInput);
                  } else if (e.key === 'Backspace' && !venueInput && venues.length > 0) {
                    setVenues((prev) => prev.slice(0, -1));
                  }
                }}
                placeholder={t('refereeEvents.venuePlaceholder')}
                aria-label={t('refereeEvents.venue')}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                className="btn-secondary h-[38px] shrink-0 px-2.5"
                disabled={!venueInput.trim()}
                aria-label={t('refereeEvents.addVenue')}
                onClick={() => addVenues(venueInput)}
              >
                <Plus size={14} strokeWidth={2} />
              </button>
            </div>
            {availableVenues.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-text-3">
                  {t('refereeEvents.venueSuggestions')}
                </span>
                {availableVenues.slice(0, 8).map((venue) => (
                  <Chip key={venue} className="h-6" onClick={() => addVenues(venue)}>
                    {venue}
                  </Chip>
                ))}
              </div>
            )}
            <p className="text-[11px] text-text-3">{t('refereeEvents.venueHint')}</p>
          </div>
        </Field>

        <div className="sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <span className="field-label">{t('refereeEvents.timeSection')}</span>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-[11px] text-text-3 underline-offset-2 hover:text-text hover:underline"
              >
                {t('refereeEvents.clearDates')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DatePicker
              value={startDate}
              onChange={setStartDate}
              max={endDate || undefined}
              ariaLabel={t('refereeEvents.startDate')}
            />
            <DatePicker
              value={endDate}
              onChange={setEndDate}
              min={startDate || undefined}
              ariaLabel={t('refereeEvents.endDate')}
            />
          </div>
          <p className="mt-1 text-[11px] text-text-3">{t('refereeEvents.timeHint')}</p>
        </div>

        <div className="sm:col-span-2">
          <span className="field-label">{t('refereeEvents.format')}</span>
          <div className="flex flex-wrap gap-1.5">
            {REFEREE_EVENT_FORMATS.map((value) => (
              <Chip key={value} active={format === value} onClick={() => setFormat(value)}>
                {t(`refereeEvents.formats.${value}`)}
              </Chip>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <div className="field-label">{t('refereeEvents.feeSection')}</div>
          <p className="mb-2 mt-0.5 text-[11px] text-text-3">
            {format === '5v5' ? t('refereeEvents.fee5v5Hint') : t('refereeEvents.feeStandardHint')}
          </p>
          {format === '5v5' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label={t('refereeEvents.fees.single')}>
                <TextInput
                  value={singleFee}
                  onChange={(e) => setSingleFee(e.target.value)}
                  inputMode="decimal"
                  placeholder="200"
                />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label={t('refereeEvents.fees.main')}>
                <TextInput
                  value={mainFee}
                  onChange={(e) => setMainFee(e.target.value)}
                  inputMode="decimal"
                  placeholder="300"
                />
              </Field>
              <Field label={t('refereeEvents.fees.assistant')}>
                <TextInput
                  value={assistantFee}
                  onChange={(e) => setAssistantFee(e.target.value)}
                  inputMode="decimal"
                  placeholder="150"
                />
              </Field>
              <Field label={t('refereeEvents.fees.fourth')}>
                <TextInput
                  value={fourthFee}
                  onChange={(e) => setFourthFee(e.target.value)}
                  inputMode="decimal"
                  placeholder="100"
                />
              </Field>
            </div>
          )}
        </div>

        <Field
          label={t('refereeEvents.manualTotal')}
          optional
          optionalLabel={t('common.optional')}
          hint={t('refereeEvents.manualTotalHint')}
          className="sm:col-span-2"
        >
          <TextInput
            value={manualTotal}
            onChange={(e) => setManualTotal(e.target.value)}
            inputMode="decimal"
            placeholder={t('refereeEvents.manualTotalPlaceholder')}
          />
        </Field>

        <div className="sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <span className="field-label">{t('refereeEvents.linkedRecords')}</span>
            <span className="text-[11px] text-text-3 num">
              {t('refereeEvents.selectedCount', { count: selectedIds.size })}
            </span>
          </div>
          <p className="mb-2 mt-0.5 text-[11px] text-text-3">
            {t('refereeEvents.linkedRecordsHint')}
          </p>
          {refereeActivities.length === 0 ? (
            <div className="panel px-3 py-4 text-center text-[11.5px] text-text-3">
              {t('refereeEvents.noRefereeRecords')}
            </div>
          ) : (
            <div className="panel max-h-[240px] overflow-y-auto px-2 py-1">
              <div className="divide-y divide-border-soft">
                {refereeActivities.map((activity) => {
                  const data =
                    activity.sportData.sport === 'referee' ? activity.sportData.data : undefined;
                  const currentEvent = linkedEvents.get(activity.id);
                  const title = refereeMatchDisplay(activity, currentEvent?.name).title ?? t('sports.referee');
                  const roleLabel = data?.role
                    ? t(`refereeRoles.${data.role}`)
                    : t('refereeEvents.unknownRole');
                  const matchup = refereeMatchupLabel(data);
                  const otherName = currentEvent?.id === event?.id ? undefined : currentEvent?.name;
                  return (
                    <label
                      key={activity.id}
                      className="flex cursor-pointer items-start gap-2 px-1.5 py-2 hover:bg-surface-hover"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.has(activity.id)}
                        onChange={() => toggleActivity(activity.id)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-medium text-text">
                            {title}
                          </span>
                          {activity.raceTypeLabel && (
                            <span className="shrink-0 rounded-[2px] border border-border px-1 py-px text-[11px] text-text-2">
                              {activity.raceTypeLabel}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-text-3">
                          {matchup && (
                            <>
                              <span className="text-text-2">{matchup}</span>
                              <span aria-hidden>·</span>
                            </>
                          )}
                          <span className="num">{dateKeyFromIso(activity.startAt)}</span>
                          <span aria-hidden>·</span>
                          <span>{roleLabel}</span>
                          {otherName && (
                            <span className="tag">
                              {t('refereeEvents.inOtherEvent', { name: otherName })}
                            </span>
                          )}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[11.5px] text-danger sm:col-span-2">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
