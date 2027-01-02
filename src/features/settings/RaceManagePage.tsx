import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, MapPin, Pencil, Pin, Plus, Trash2, Trophy, Users } from 'lucide-react';
import type { SportType } from '@/core/models';
import { useUiStore } from '@/core/theme/theme';
import { allActivities } from '@/core/dev/savedActivities';
import { refereeMatchDefaults } from '@/core/refereeEvents/calc';
import { loadRefereeEvents } from '@/core/refereeEvents/store';
import type { RefereeMatchDefaults } from '@/core/refereeEvents/types';
import {
  addRaceShortcut,
  allRaceShortcuts,
  refereeDivisionSettingsForEvent,
  refereeDivisionShortcutGroups,
  removeRaceShortcut,
  renameRaceShortcut,
  saveRefereeDivisionSettings,
  saveRefereeDivisionShortcut,
  toggleRaceShortcutPin,
  type RaceShortcutEntry,
  type ShortcutField,
} from '@/core/dev/raceShortcuts';
import { PageHeader } from '@/shared/components/PageHeader';
import { EmptyState } from '@/shared/components/EmptyState';
import { Sheet } from '@/shared/components/Sheet';
import { Field, TextInput } from '@/shared/components/Field';
import { Select } from '@/shared/components/Select';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { cn } from '@/shared/cn';
import {
  matchSettingsInput,
  parseMatchSettingsInput,
  RefereeMatchSettingsFields,
} from '@/features/history/RefereeMatchSettingsFields';

type EntryField = Extract<ShortcutField, 'events' | 'venues' | 'teams' | 'subEvents'>;

const RACE_SPORTS: SportType[] = ['running', 'football', 'referee'];
const TEAM_SPORTS: SportType[] = ['football', 'referee'];

function entryFieldsFor(sport: SportType): EntryField[] {
  if (sport === 'referee') return ['events', 'venues', 'teams', 'subEvents'];
  if (TEAM_SPORTS.includes(sport)) return ['events', 'venues', 'teams'];
  return ['events', 'venues'];
}

type EditorState =
  | { mode: 'add' }
  | { mode: 'edit'; sport: SportType; field: EntryField; name: string }
  | null;

function formatShortDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'numeric',
    day: 'numeric',
  }).format(date);
}

function EntryRow({
  entry,
  language,
  onEdit,
  onTogglePin,
  onRemove,
}: {
  entry: RaceShortcutEntry;
  language: string;
  onEdit: () => void;
  onTogglePin: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const pinLabel = entry.pinned ? t('settings.unpin') : t('settings.pin');
  const lastUsed = formatShortDate(entry.lastUsedAt, language);
  return (
    <div className="flex min-h-[44px] items-center gap-1 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium text-text">{entry.name}</span>
        {(entry.pinned || lastUsed) && (
          <span className="mt-0.5 block text-[11px] text-text-3">
            {[entry.pinned && t('settings.pinned'), lastUsed && t('settings.lastUsedOn', { date: lastUsed })].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      <button
        type="button"
        aria-label={t('common.edit')}
        title={t('common.edit')}
        onClick={onEdit}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
      >
        <Pencil size={12} strokeWidth={1.8} />
      </button>
      <button
        type="button"
        aria-pressed={entry.pinned}
        aria-label={pinLabel}
        title={pinLabel}
        onClick={onTogglePin}
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface-2',
          entry.pinned ? 'text-accent-text' : 'text-text-3',
        )}
      >
        <Pin size={13} strokeWidth={1.8} className={entry.pinned ? 'fill-current' : undefined} />
      </button>
      <button
        type="button"
        aria-label={t('common.delete')}
        title={t('common.delete')}
        onClick={onRemove}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-danger"
      >
        <Trash2 size={13} strokeWidth={1.8} />
      </button>
    </div>
  );
}

export function RaceManagePage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const [tick, setTick] = useState(0);
  const [editor, setEditor] = useState<EditorState>(null);
  const [draftSport, setDraftSport] = useState<SportType>('running');
  const [draftField, setDraftField] = useState<EntryField>('events');
  const [draftName, setDraftName] = useState('');
  const [draftEventKey, setDraftEventKey] = useState('');
  const [draftSettings, setDraftSettings] = useState(() => matchSettingsInput());
  const [divisionError, setDivisionError] = useState<string | null>(null);

  const { groups, divisionGroups, events, activities } = useMemo(() => {
    const events = loadRefereeEvents();
    const activities = allActivities();
    const divisionGroups = refereeDivisionShortcutGroups(events, activities);
    const groups = allRaceShortcuts().filter((group) => group.events.length || group.venues.length || group.teams.length);
    if (divisionGroups.some((group) => group.entries.length) && !groups.some((group) => group.sport === 'referee')) {
      groups.push({ sport: 'referee', events: [], venues: [], teams: [], matchTimes: [], subEvents: [] });
    }
    return { groups, divisionGroups, events, activities };
  }, [tick]);
  const chosenEvent = divisionGroups.find((group) => group.key === draftEventKey);
  const selectedConfiguration = events.find((event) => event.id === chosenEvent?.eventId);
  const divisions = useMemo(() => refereeDivisionSettingsForEvent(selectedConfiguration, activities, chosenEvent),
    [selectedConfiguration, activities, chosenEvent]);
  const previousDivision = editor?.mode === 'edit' && editor.field === 'subEvents' ? editor.name : undefined;
  const firstDivision = divisions[0];
  const inheritsFrom = firstDivision?.name !== previousDivision ? firstDivision : undefined;
  const parentDefaults: RefereeMatchDefaults = selectedConfiguration ?? { format: '11v11', fees: {} };
  const inherited = inheritsFrom ? refereeMatchDefaults({ ...parentDefaults, divisions }, inheritsFrom.name) : parentDefaults;
  const configuredEventNames = new Set(divisionGroups.filter((group) => group.eventId).map((group) => group.eventName));
  const divisionEventOptions = divisionGroups.filter((group) => group.eventId || !configuredEventNames.has(group.eventName));
  const canSave = draftName.trim() && (draftField !== 'subEvents' || chosenEvent);

  const fieldLabel = (field: EntryField) => {
    if (field === 'events') return t('settings.raceEvents');
    if (field === 'venues') return t('settings.raceVenues');
    if (field === 'teams') return t('settings.raceTeams');
    return t('settings.raceSubEvents');
  };

  const refresh = () => setTick((value) => value + 1);

  const openAdd = () => {
    setDraftSport('running');
    setDraftField('events');
    setDraftName('');
    setDraftEventKey('');
    setDraftSettings(matchSettingsInput());
    setDivisionError(null);
    setEditor({ mode: 'add' });
  };

  const selectDraftSport = (next: SportType) => {
    setDraftSport(next);
    if (!entryFieldsFor(next).includes(draftField)) setDraftField('events');
  };

  const openEdit = (sport: SportType, field: EntryField, entry: RaceShortcutEntry, eventKey?: string) => {
    setDraftSport(sport);
    setDraftField(field);
    setDraftName(entry.name);
    setDraftEventKey(eventKey ?? '');
    const parent = divisionGroups.find((group) => group.key === eventKey);
    const event = events.find((item) => item.id === parent?.eventId);
    setDraftSettings(matchSettingsInput(event?.divisions?.find((division) => division.name === entry.name)));
    setDivisionError(null);
    setEditor({ mode: 'edit', sport, field, name: entry.name });
  };

  const closeEditor = () => setEditor(null);

  const save = () => {
    if (!editor || !canSave) return;
    const name = draftName.trim();
    if (draftField === 'subEvents' && chosenEvent) {
      if (name !== previousDivision && (
        divisions.some((division) => division.name === name) || chosenEvent.entries.some((entry) => entry.name === name)
      )) {
        setDivisionError(t('refereeEvents.errorDivisionExists'));
        return;
      }
      const { settings, error } = parseMatchSettingsInput(draftSettings, draftSettings.format || inherited.format);
      if (error) {
        setDivisionError(t(`refereeEvents.${error}`));
        return;
      }
      if (!saveRefereeDivisionSettings(chosenEvent, name, { previousName: previousDivision, settings })) {
        setDivisionError(t('refereeEvents.errorDivisionChanged'));
        return;
      }
    } else if (editor.mode === 'edit') {
      renameRaceShortcut(editor.sport, editor.field, editor.name, name);
    } else {
      addRaceShortcut(draftSport, draftField, name);
    }
    setEditor(null);
    refresh();
  };

  const updatePin = (sport: SportType, field: EntryField, name: string) => {
    toggleRaceShortcutPin(sport, field, name);
    refresh();
  };

  const remove = (sport: SportType, field: EntryField, name: string) => {
    removeRaceShortcut(sport, field, name);
    refresh();
  };

  const addButton = (
    <button type="button" className="btn-secondary" onClick={openAdd}>
      <Plus size={13} strokeWidth={2} />
      {t('settings.addRaceEntry')}
    </button>
  );

  return (
    <div className="pb-6">
      <PageHeader
        title={t('settings.raceManagement')}
        description={t('settings.raceManagementDesc')}
        back
        onBack={onBack}
        actions={addButton}
      />

      {groups.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Trophy}
            title={t('settings.raceEmptyTitle')}
            description={t('settings.raceEmptyDesc')}
            action={addButton}
            compact
          />
        </div>
      ) : (
        <>
          <p className="mb-2 px-1 text-[11px] text-text-3">{t('settings.raceHint')}</p>
          {groups.map((group) => (
            <section key={group.sport} className="mb-5">
              <h2 className="micro mb-1.5 px-1">{t(`sports.${group.sport}`)}</h2>
              <div className="panel divide-y divide-border-soft px-3.5">
                {group.events.length > 0 && (
                  <div className="py-1">
                    <div className="micro flex items-center gap-1.5 pt-2 pb-1">
                      <Trophy size={11} strokeWidth={1.8} aria-hidden />
                      {t('settings.raceEvents')}
                    </div>
                    {group.events.map((entry) => (
                      <EntryRow
                        key={entry.name}
                        entry={entry}
                        language={language}
                        onEdit={() => openEdit(group.sport, 'events', entry)}
                        onTogglePin={() => updatePin(group.sport, 'events', entry.name)}
                        onRemove={() => remove(group.sport, 'events', entry.name)}
                      />
                    ))}
                  </div>
                )}
                {group.venues.length > 0 && (
                  <div className="py-1">
                    <div className="micro flex items-center gap-1.5 pt-2 pb-1">
                      <MapPin size={11} strokeWidth={1.8} aria-hidden />
                      {t('settings.raceVenues')}
                    </div>
                    {group.venues.map((entry) => (
                      <EntryRow
                        key={entry.name}
                        entry={entry}
                        language={language}
                        onEdit={() => openEdit(group.sport, 'venues', entry)}
                        onTogglePin={() => updatePin(group.sport, 'venues', entry.name)}
                        onRemove={() => remove(group.sport, 'venues', entry.name)}
                      />
                    ))}
                  </div>
                )}
                {group.teams.length > 0 && (
                  <div className="py-1">
                    <div className="micro flex items-center gap-1.5 pt-2 pb-1">
                      <Users size={11} strokeWidth={1.8} aria-hidden />
                      {t('settings.raceTeams')}
                    </div>
                    {group.teams.map((entry) => (
                      <EntryRow
                        key={entry.name}
                        entry={entry}
                        language={language}
                        onEdit={() => openEdit(group.sport, 'teams', entry)}
                        onTogglePin={() => updatePin(group.sport, 'teams', entry.name)}
                        onRemove={() => remove(group.sport, 'teams', entry.name)}
                      />
                    ))}
                  </div>
                )}
                {group.sport === 'referee' && divisionGroups.some((event) => event.entries.length) && (
                  <div className="py-1">
                    <div className="micro flex items-center gap-1.5 pt-2 pb-1">
                      <Layers size={11} strokeWidth={1.8} aria-hidden />
                      {t('settings.raceSubEvents')}
                    </div>
                    {divisionGroups.filter((event) => event.entries.length).map((event) => (
                      <div key={event.key} className="border-t border-border-soft py-1">
                        <h3 className="py-1 text-[12px] font-medium text-text-2">{event.eventName}</h3>
                        {event.entries.map((entry) => (
                          <EntryRow
                            key={entry.name}
                            entry={entry}
                            language={language}
                            onEdit={() => openEdit(group.sport, 'subEvents', entry, event.key)}
                            onTogglePin={() => {
                              saveRefereeDivisionShortcut(event, entry.name, { pinned: !entry.pinned });
                              refresh();
                            }}
                            onRemove={() => {
                              saveRefereeDivisionShortcut(event, entry.name, { hidden: true });
                              refresh();
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </>
      )}

      <Sheet
        open={editor !== null}
        onClose={closeEditor}
        title={editor?.mode === 'edit' ? t('settings.editRaceEntry') : t('settings.addRaceEntry')}
        footer={
          <div className="space-y-2">
            {draftField === 'subEvents' && divisionError && (
              <p role="alert" className="text-[11.5px] text-danger">{divisionError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={closeEditor}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn-primary" disabled={!canSave} onClick={save}>
                {t('common.save')}
              </button>
            </div>
          </div>
        }
      >
        <div className="grid gap-3">
          {editor?.mode === 'edit' ? (
            <p className="text-[11.5px] text-text-3">
              {t(`sports.${editor.sport}`)}
              {' · '}
              {fieldLabel(editor.field)}
              {chosenEvent && ` · ${chosenEvent.eventName}`}
            </p>
          ) : (
            <>
              <Field label={t('settings.raceSport')}>
                <Select
                  value={draftSport}
                  onChange={(value) => selectDraftSport(value as SportType)}
                  ariaLabel={t('settings.raceSport')}
                  options={RACE_SPORTS.map((sport) => ({
                    value: sport,
                    label: t(`sports.${sport}`),
                  }))}
                />
              </Field>
              <Field label={t('settings.raceEntryType')}>
                <SegmentedControl<EntryField>
                  ariaLabel={t('settings.raceEntryType')}
                  value={draftField}
                  onChange={setDraftField}
                  options={entryFieldsFor(draftSport).map((field) => ({
                    value: field,
                    label: fieldLabel(field),
                  }))}
                />
              </Field>
              {draftField === 'subEvents' && (
                <Field label={t('settings.divisionEvent')} hint={divisionGroups.length ? undefined : t('settings.divisionEventEmpty')}>
                  <Select
                    value={draftEventKey}
                    onChange={(key) => {
                      setDraftEventKey(key);
                      setDivisionError(null);
                    }}
                    ariaLabel={t('settings.divisionEvent')}
                    placeholder={t('settings.chooseDivisionEvent')}
                    options={divisionEventOptions.map((event) => ({ value: event.key, label: event.eventName }))}
                  />
                </Field>
              )}
            </>
          )}
          <Field label={t('settings.raceEntryName')}>
            <TextInput
              value={draftName}
              autoFocus
              placeholder={
                draftField === 'events'
                  ? t('settings.raceNamePlaceholder')
                  : draftField === 'venues'
                    ? t('settings.venueNamePlaceholder')
                    : draftField === 'teams'
                      ? t('settings.teamNamePlaceholder')
                      : t('settings.subEventNamePlaceholder')
              }
              onChange={(event) => {
                setDraftName(event.target.value);
                setDivisionError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) save();
              }}
            />
          </Field>
          {draftField === 'subEvents' && chosenEvent && (
            <fieldset className="min-w-0 space-y-2 border-t border-border-soft pt-2">
              <legend className="field-label pr-2">{t('refereeEvents.divisions')}</legend>
              <p className="text-[11px] text-text-3">
                {inheritsFrom
                  ? t('refereeEvents.inheritDivision', { name: inheritsFrom.name })
                  : t('refereeEvents.inheritParent')}
              </p>
              <RefereeMatchSettingsFields
                value={draftSettings}
                inherited={inherited}
                onChange={(next) => {
                  setDraftSettings(next);
                  setDivisionError(null);
                }}
              />
            </fieldset>
          )}
        </div>
      </Sheet>
    </div>
  );
}
