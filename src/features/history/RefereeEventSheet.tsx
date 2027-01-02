import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Plus, X } from 'lucide-react';
import type { Activity } from '@/core/models/activity';
import type {
  RefereeEvent,
  RefereeEventDivision,
  RefereeEventDraft,
  RefereeMatchDefaults,
} from '@/core/refereeEvents/types';
import {
  dateKeyFromIso,
  refereeDivisionsForEvent,
  refereeFormatOf,
  refereeMatchDefaults,
  refereeMatchDisplay,
  refereeMatchFeeWarning,
  refereeMatchupLabel,
} from '@/core/refereeEvents/calc';
import { indexRefereeEventsByActivity, saveRefereeEvent } from '@/core/refereeEvents/store';
import {
  preserveLegacyRefereeDivisions,
  renameLinkedEventActivities,
  renameSavedEventActivities,
} from '@/core/dev/savedActivities';
import {
  refereeDivisionSettingsForEvent,
  refereeDivisionShortcutGroups,
  renameRaceShortcut,
  saveRefereeDivisionShortcut,
} from '@/core/dev/raceShortcuts';
import { Chip } from '@/shared/components/Chip';
import { DatePicker } from '@/shared/components/DatePicker';
import { EventNameCombobox } from '@/shared/components/EventNameCombobox';
import { Field, TextInput } from '@/shared/components/Field';
import { Sheet } from '@/shared/components/Sheet';
import {
  matchSettingsInput,
  parseMatchSettingsInput,
  RefereeMatchSettingsFields,
  type MatchSettingsInput,
} from './RefereeMatchSettingsFields';

interface RefereeEventSheetProps {
  event?: RefereeEvent;
  presetActivityId?: string;
  activities: Activity[];
  events: RefereeEvent[];
  onClose: () => void;
  onSaved: () => void;
}

interface DivisionInput {
  name: string;
  value: MatchSettingsInput;
}

function divisionInput(division: RefereeEventDivision): DivisionInput {
  return { name: division.name, value: matchSettingsInput(division) };
}

function parseDivisions(inputs: DivisionInput[], defaults: RefereeMatchDefaults) {
  const divisions: RefereeEventDivision[] = [];
  let error: { name: string; reason: 'errorFee' | 'errorHalfDuration' } | undefined;
  for (const { name, value } of inputs) {
    const inherited = refereeMatchDefaults({ ...defaults, divisions }, name);
    const parsed = parseMatchSettingsInput(value, value.format || inherited.format);
    if (parsed.error && !error) error = { name, reason: parsed.error };
    divisions.push({ name, ...parsed.settings });
  }
  return { divisions, error };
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
  const [settingsInput, setSettingsInput] = useState(() => matchSettingsInput(event ?? { format: '11v11' }));
  const shortcutGroup = useMemo(() => event
    ? refereeDivisionShortcutGroups(events, activities).find((group) => group.eventId === event.id)
    : undefined, [event, events, activities]);
  const [divisionInputs, setDivisionInputs] = useState<DivisionInput[]>(() =>
    refereeDivisionSettingsForEvent(event, activities, shortcutGroup).map(divisionInput));
  const [divisionName, setDivisionName] = useState('');
  const [openDivision, setOpenDivision] = useState<string>();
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
  const selectedDivisions = refereeDivisionsForEvent(
    { name: event?.name ?? name, activityIds: [...selectedIds] },
    refereeActivities,
    (activityId) => linkedEvents.get(activityId)?.name,
  );
  const selectedDivisionNames = new Set(selectedDivisions.map((division) => division.name));
  const configuredNames = new Set(divisionInputs.map((division) => division.name));
  const visibleDivisions = [
    ...divisionInputs,
    ...selectedDivisions.filter((division) => !configuredNames.has(division.name)).map(divisionInput),
  ];
  const pendingDivisionName = divisionName.trim();
  const divisionExists = visibleDivisions.some((division) => division.name === pendingDivisionName);
  const parentFormat = settingsInput.format || '11v11';
  const parentSettings = parseMatchSettingsInput(settingsInput, parentFormat);
  const settings = { ...parentSettings.settings, format: parentFormat, fees: parentSettings.settings.fees ?? {} };
  const parsedDivisions = parseDivisions(visibleDivisions, settings);
  const liveSettings = { ...settings, divisions: parsedDivisions.divisions };
  const warnings = (() => {
    let roleMismatchCount = 0;
    let formatMismatchCount = 0;
    for (const activity of refereeActivities) {
      if (!selectedIds.has(activity.id) || activity.sportData.sport !== 'referee') continue;
      const division = refereeMatchDisplay(activity, linkedEvents.get(activity.id)?.name ?? event?.name ?? name).subEvent;
      const { format } = refereeMatchDefaults(liveSettings, division);
      const warning = refereeMatchFeeWarning(format, refereeFormatOf(activity), activity.sportData.data.role);
      if (warning === 'roleMismatchWarning') roleMismatchCount += 1;
      if (warning === 'formatMismatchWarning') formatMismatchCount += 1;
    }
    return { roleMismatchCount, formatMismatchCount };
  })();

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

  function addDivision() {
    if (!pendingDivisionName || divisionExists) return;
    setDivisionInputs([...visibleDivisions, divisionInput({ name: pendingDivisionName })]);
    setOpenDivision(pendingDivisionName);
    setDivisionName('');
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
    if (parentSettings.error) {
      setError(t(`refereeEvents.${parentSettings.error}`));
      return;
    }
    if (parsedDivisions.error) {
      const { name: division, reason } = parsedDivisions.error;
      setOpenDivision(division);
      setError(t('refereeEvents.divisionError', { name: division, reason: t(`refereeEvents.${reason}`) }));
      return;
    }
    const manual = parseAmount(manualTotal);
    if (manual === null) {
      setError(t('refereeEvents.errorTotal'));
      return;
    }
    const divisions = pendingDivisionName && !divisionExists
      ? [...parsedDivisions.divisions, { name: pendingDivisionName }]
      : parsedDivisions.divisions;
    const draft: RefereeEventDraft = {
      ...(event ? { id: event.id } : {}),
      name: name.trim(),
      venues: [...new Set([...venues, ...splitVenues(venueInput)])],
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...settings,
      divisions,
      activityIds: [...selectedIds],
      ...(manual != null ? { manualTotal: manual } : {}),
    };
    const affectedActivityIds = new Set([...selectedIds, ...(event?.activityIds ?? [])]);
    preserveLegacyRefereeDivisions(affectedActivityIds, (activityId) => linkedEvents.get(activityId)?.name ?? name.trim());
    const savedEvent = saveRefereeEvent(draft);
    if (shortcutGroup) {
      const savedNames = new Set(divisions.map((division) => division.name));
      for (const entry of shortcutGroup.entries) {
        if (entry.eventKey && !savedNames.has(entry.name)) {
          saveRefereeDivisionShortcut(shortcutGroup, entry.name, { hidden: true });
        }
      }
    }
    if (event && event.name.trim() !== savedEvent.name) {
      renameLinkedEventActivities(event.activityIds, savedEvent.name, event.name);
      renameSavedEventActivities('referee', event.name, savedEvent.name);
      renameRaceShortcut('referee', 'events', event.name, savedEvent.name);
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
          {error && <p role="alert" className="text-[11.5px] text-danger">{error}</p>}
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

        <fieldset className="min-w-0 border-t border-border-soft pt-2 sm:col-span-2">
          <legend className="field-label pr-2">{t('refereeEvents.parentSettings')}</legend>
          <RefereeMatchSettingsFields value={settingsInput} onChange={(next) => {
            setSettingsInput(next);
            setError(null);
          }} />
        </fieldset>

        <section className="min-w-0 space-y-2 border-t border-border-soft pt-3 sm:col-span-2">
          <h3 className="field-label">{t('refereeEvents.divisions')}</h3>
          <p className="text-[11.5px] text-text-3">{t('refereeEvents.divisionsHint')}</p>
          <div className="flex items-center gap-2">
            <TextInput
              value={divisionName}
              onChange={(e) => setDivisionName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) addDivision();
              }}
              aria-label={t('refereeEvents.divisionName')}
              placeholder={t('add.subEventPlaceholder')}
              className="min-w-0 flex-1"
            />
            <button type="button" className="btn-secondary shrink-0" disabled={!pendingDivisionName || divisionExists} onClick={addDivision}>
              <Plus size={13} aria-hidden />{t('refereeEvents.addDivision')}
            </button>
          </div>
          {visibleDivisions.map(({ name: division, value }, index) => {
            const isOpen = openDivision === division;
            const inherited = index === 0 ? settings : refereeMatchDefaults(liveSettings, visibleDivisions[0].name);
            return (
              <div key={division} className="panel">
                <div className="flex items-center gap-1 px-2">
                  <button
                    type="button"
                    onClick={() => setOpenDivision(isOpen ? undefined : division)}
                    aria-expanded={isOpen}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-1 text-left text-[12.5px]"
                  >
                    <ChevronDown size={14} className={isOpen ? 'shrink-0 rotate-180' : 'shrink-0'} aria-hidden />
                    <span className="truncate font-medium">{division}</span>
                    {index === 0 && <span className="tag shrink-0">{t('refereeEvents.divisionDefaults')}</span>}
                    <span className="ml-auto shrink-0 text-text-3">{t(`refereeEvents.formats.${value.format || inherited.format}`)}</span>
                  </button>
                  {!selectedDivisionNames.has(division) && (
                    <button
                      type="button"
                      onClick={() => setDivisionInputs(visibleDivisions.filter((item) => item.name !== division))}
                      aria-label={t('refereeEvents.removeDivision', { name: division })}
                      className="touch-target flex h-8 w-8 shrink-0 items-center justify-center text-text-3 hover:text-danger"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {isOpen && (
                  <fieldset aria-label={division} className="min-w-0 space-y-2 border-t border-border-soft px-3 py-2.5">
                    <p className="text-[11px] text-text-3">
                      {index === 0
                        ? t('refereeEvents.inheritParent')
                        : t('refereeEvents.inheritDivision', { name: visibleDivisions[0].name })}
                    </p>
                    <RefereeMatchSettingsFields
                      value={value}
                      inherited={inherited}
                      onChange={(next) => {
                        setDivisionInputs(visibleDivisions.map((item) => item.name === division ? { name: division, value: next } : item));
                        setError(null);
                      }}
                    />
                  </fieldset>
                )}
              </div>
            );
          })}
        </section>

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

      </div>
    </Sheet>
  );
}
