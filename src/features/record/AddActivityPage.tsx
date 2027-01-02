import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Pin, Plus, Trash2, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import {
  type Activity,
  type ActivityKind,
  type ExerciseFeeling,
  type ExerciseMeasure,
  type ExerciseSet,
  type Feeling,
  type RefereeData,
  type RefereeRole,
  type RunningData,
  type SportData,
  type SportType,
  type StrengthBodyGroup,
  type StrengthBodyPart,
  type StrengthData,
} from '@/core/models';
import { saveActivity, allActivities } from '@/core/dev/savedActivities';
import { manualTagsFor } from '@/core/dev/recordTags';
import {
  assignActivityToEvent,
  eventForActivity,
  loadRefereeEvents,
} from '@/core/refereeEvents/store';
import {
  REFEREE_ROLES_FUTSAL,
  REFEREE_ROLES_STANDARD,
  eventTeamNames,
  isSameRefereeTeam,
  refereeEventTitle,
  refereeHalfMinutesText,
  refereeMatchDefaults,
  refereeMatchDisplay,
  refereeMatchFeeWarning,
  sortRefereeEvents,
} from '@/core/refereeEvents/calc';
import type { RefereeEvent } from '@/core/refereeEvents/types';
import { clearRefereeMatchDraft, loadRefereeMatchDraft, saveRefereeMatchDraft } from '@/core/refereeEvents/matchDraft';
import { raceTypeOptionsFor, recordRaceTypeSelection } from '@/core/raceTypes/store';
import { computeStrengthLoad } from '@/core/utils/format';
import {
  ALL_PARTS,
  GROUP_PARTS,
  GYM_EXERCISES,
  STRENGTH_GROUPS,
  exerciseName,
  findGymExercise,
  groupOfPart,
} from '@/core/gym/catalog';
import {
  loadExerciseOrder,
  orderedExercisesForPart,
  saveExerciseOrder,
  type ExerciseOrder,
} from '@/core/gym/exerciseOrder';
import {
  addCustomExercise,
  customExercisesForPart,
  loadCustomExercises,
  removeCustomExercise,
  toGymExerciseDef,
  type CustomExercise,
} from '@/core/gym/customExercises';
import {
  buildSetEntry,
  resolveExerciseMeasure,
  totalVolumeKg as computeTotalVolumeKg,
} from '@/core/gym/sets';
import {
  raceShortcutsFor,
  recordRaceShortcut,
  refereeDivisionEventKey,
  refereeDivisionShortcutGroups,
  toggleRaceShortcutPin,
  type RaceShortcutEntry,
} from '@/core/dev/raceShortcuts';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { EventNameCombobox } from '@/shared/components/EventNameCombobox';
import { Select } from '@/shared/components/Select';
import { DatePicker } from '@/shared/components/DatePicker';
import { Chip } from '@/shared/components/Chip';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { SportIcon, sportColorVar } from '@/shared/components/SportIcon';
import { FormSection, RatingScale } from './parts';

const WORKOUT_TYPES = ['easy', 'long', 'tempo', 'interval', 'recovery', 'race_pace', 'other'] as const;
const SPORTS: { sport: SportType; enabled: boolean }[] = [
  { sport: 'running', enabled: true },
  { sport: 'football', enabled: true },
  { sport: 'referee', enabled: true },
  { sport: 'strength', enabled: true },
  { sport: 'cycling', enabled: false },
  { sport: 'hiking', enabled: false },
];
const SPLIT_SPORTS: SportType[] = ['running', 'football', 'hiking'];
const RACE_SPORTS: SportType[] = ['running', 'football', 'referee'];

interface SplitRow {
  distance: string;
  time: string;
  pace: string;
  hr: string;
}

interface ExerciseSetDraft {
  reps: string;
  duration: string;
  weight: string;
}

interface ExerciseDraft {
  part: StrengthBodyPart | null;
  exerciseId?: string;
  custom: boolean;
  name: string;
  nameEn?: string;
  targetsZh?: string;
  targetsEn?: string;
  measure: ExerciseMeasure;
  feeling: ExerciseFeeling | null;
  sets: ExerciseSetDraft[];
}

type ShortcutField = 'events' | 'venues' | 'matchTimes' | 'teams';

const EXERCISE_FEELINGS: ExerciseFeeling[] = ['easy', 'challenging', 'hard', 'pain'];

const LEGACY_GROUP: Record<string, StrengthBodyGroup> = {
  full_body: 'upper',
  upper: 'upper',
  push: 'upper',
  pull: 'upper',
  lower: 'lower',
  legs: 'lower',
  core: 'core',
  other: 'upper',
};

function localDateInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function parseDuration(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  const parts = trimmed.split(':').map(Number);
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return Math.round(parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  const minutes = Number(trimmed);
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : 0;
}

function parseNumber(input: string): number | undefined {
  const numeric = Number.parseFloat(input.replace(/[^\d.]/g, ''));
  return Number.isFinite(numeric) ? numeric : undefined;
}

function parseDistanceM(input: string): number | undefined {
  const km = parseNumber(input);
  return km != null && km > 0 ? Math.round(km * 1000) : undefined;
}

function feelingFromScore(score: number): Feeling {
  if (score >= 9) return 'great';
  if (score >= 7) return 'good';
  if (score >= 5) return 'ok';
  if (score >= 3) return 'bad';
  return 'awful';
}

function feelingScore(feeling: Feeling | undefined): number {
  switch (feeling) {
    case 'great':
      return 9;
    case 'good':
      return 7;
    case 'ok':
      return 5;
    case 'bad':
      return 3;
    case 'awful':
      return 1;
    default:
      return 7;
  }
}

function dateInputFromIso(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function durationInput(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function parseMinutes(input: string): number | undefined {
  const value = Number.parseFloat(input.replace(/[^\d.\-]/g, ''));
  const seconds = Math.round(value * 60);
  return value >= 0 && Number.isSafeInteger(seconds) ? seconds : undefined;
}

const IMPROVEMENTS = [
  'dribbling',
  'tackling',
  'passing',
  'shooting',
  'positioning',
  'vision',
  'stamina',
  'defending',
  'decision',
] as const;

export function AddActivityPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { state: navigationState } = useLocation();
  const { sport: sportParam, id: editId } = useParams();
  const [params] = useSearchParams();
  const editing = editId ? allActivities().find((entry) => entry.id === editId) : undefined;
  const editingRunning =
    editing && editing.sportData.sport === 'running' ? editing.sportData.data : undefined;
  const editingFootball =
    editing && editing.sportData.sport === 'football' ? editing.sportData.data : undefined;
  const editingReferee =
    editing && editing.sportData.sport === 'referee' ? editing.sportData.data : undefined;
  const editingStrength =
    editing && editing.sportData.sport === 'strength' ? editing.sportData.data : undefined;
  const events = useMemo(() => loadRefereeEvents(), []);
  const linkedEditingEvent = editing ? eventForActivity(events, editing.id) : undefined;
  const initialKind = editing?.kind ?? (
    sportParam === 'referee' || params.get('kind') === 'race' ? 'race' : 'training'
  );
  const [kind, setKind] = useState<ActivityKind>(initialKind);
  const [sport, setSport] = useState<SportType>(() => {
    const initial = editing?.sport ?? (sportParam as SportType) ?? 'running';
    return initialKind === 'race' && !RACE_SPORTS.includes(initial) ? 'running' : initial;
  });
  const isRace = kind === 'race';
  const isRefereeRace = isRace && sport === 'referee';
  const raceTypes = useMemo(() => raceTypeOptionsFor(sport), [sport]);
  const [raceTypeKey, setRaceTypeKey] = useState<string | null>(
    editing?.raceType ?? (editingReferee?.format ? `referee_${editingReferee.format}` : params.get('raceType')),
  );
  const raceType = raceTypes.some((rt) => rt.key === raceTypeKey)
    ? (raceTypeKey as string)
    : (raceTypes[0]?.key ?? '');
  const refereeRoleOptions =
    raceType === 'referee_5v5' ? REFEREE_ROLES_FUTSAL : REFEREE_ROLES_STANDARD;
  const [refereeRole, setRefereeRole] = useState<RefereeRole>(editingReferee?.role ?? 'first');
  const refereeRoleValue = refereeRoleOptions.includes(refereeRole)
    ? refereeRole
    : refereeRoleOptions[0];
  const [matchFirst, setMatchFirst] = useState<string>(() =>
    refereeHalfMinutesText(editingReferee?.matchFirstHalfSec),
  );
  const [matchSecond, setMatchSecond] = useState<string>(() =>
    refereeHalfMinutesText(editingReferee?.matchSecondHalfSec),
  );
  const [homeTeam, setHomeTeam] = useState(editingReferee?.homeTeam ?? '');
  const [awayTeam, setAwayTeam] = useState(editingReferee?.awayTeam ?? '');
  const [subEvent, setSubEvent] = useState(() =>
    editingReferee && editing ? (refereeMatchDisplay(editing, linkedEditingEvent?.name).subEvent ?? '') : '',
  );
  const [halvesEdited, setHalvesEdited] = useState<[boolean, boolean]>([Boolean(editing), Boolean(editing)]);
  const [eventId, setEventId] = useState<string>(() => linkedEditingEvent?.id ?? '');
  const selectedEvent = events.find((event) => event.id === eventId);
  const matchDefaults = selectedEvent ? refereeMatchDefaults(selectedEvent, subEvent) : undefined;
  const refereeFormat = raceType.replace('referee_', '') as NonNullable<RefereeData['format']>;
  const feeWarning = isRefereeRace && matchDefaults
    ? refereeMatchFeeWarning(matchDefaults.format, refereeFormat, refereeRoleValue)
    : undefined;
  const sameTeam = isRefereeRace && isSameRefereeTeam(homeTeam, awayTeam);
  const [refereeSaveAttempted, setRefereeSaveAttempted] = useState(false);
  const [savedDraft, setSavedDraft] = useState(loadRefereeMatchDraft);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<'saved' | 'error' | null>(null);
  const sortedEvents = useMemo(() => sortRefereeEvents(events, allActivities()), [events]);
  const eventNameSuggestions = useMemo(
    () => [...new Set(sortedEvents.map((event) => event.name.trim()).filter(Boolean))],
    [sortedEvents],
  );
  const eventTeamSuggestions = useMemo(
    () => selectedEvent ? eventTeamNames(selectedEvent, allActivities()) : [],
    [selectedEvent],
  );
  const [actualTimeTouched, setActualTimeTouched] = useState(
    Boolean(editing && editing.durationSec > 0),
  );
  const hideRefereeMetrics = sport === 'referee' && refereeRoleValue === 'fourth';
  const [workoutType, setWorkoutType] = useState<string>(editingRunning?.workoutType ?? 'easy');
  const [surface, setSurface] = useState<string>(editingRunning?.surface ?? 'road');
  const [feeling, setFeeling] = useState(editing ? feelingScore(editing.feeling) : 7);
  const [performance, setPerformance] = useState(editing?.performanceRating ?? 6);
  const [fatigue, setFatigue] = useState(editing?.fatigueLevel ?? 5);
  const [trainingValue, setTrainingValue] = useState(editing?.trainingValue ?? 5);
  const [rpe, setRpe] = useState(editing?.perceivedExertion ?? 5);
  const [improvements, setImprovements] = useState<string[]>(() =>
    editing
      ? IMPROVEMENTS.filter((key) => editing.improvementAreas.includes(t(`improvements.${key}`)))
      : [],
  );
  const [splits, setSplits] = useState<SplitRow[]>(() =>
    (editingRunning?.splits ?? editingFootball?.splits ?? []).map((split) => ({
      distance: split.distanceM ? (split.distanceM / 1000).toFixed(2) : '',
      time: split.durationSec ? durationInput(split.durationSec) : '',
      pace: split.avgPaceSecPerKm != null ? String(split.avgPaceSecPerKm) : '',
      hr: split.avgHr != null ? String(split.avgHr) : '',
    })),
  );
  const [date, setDate] = useState(editing ? dateInputFromIso(editing.startAt) : localDateInput());
  const [position, setPosition] = useState('CM');
  const [duration, setDuration] = useState(
    editing && editing.durationSec > 0 ? durationInput(editing.durationSec) : '',
  );
  const [distance, setDistance] = useState(
    editing?.distanceM ? (editing.distanceM / 1000).toFixed(2) : '',
  );
  const [avgHr, setAvgHr] = useState(
    editing?.metrics.avgHr != null ? String(editing.metrics.avgHr) : '',
  );
  const [maxHr, setMaxHr] = useState(
    editing?.metrics.maxHr != null ? String(editing.metrics.maxHr) : '',
  );
  const [calories, setCalories] = useState(
    editing?.metrics.caloriesKcal != null ? String(editing.metrics.caloriesKcal) : '',
  );
  const [journal, setJournal] = useState(editing?.notes ?? '');
  const [tags, setTags] = useState(editing?.tags.join(', ') ?? '');
  const selectedTags = tags.split(/[,，\s]+/).filter(Boolean);
  const existingTags = useMemo(() => {
    const counts = new Map<string, { count: number; last: number }>();
    for (const activity of allActivities()) {
      if (activity.kind !== kind || activity.sport !== sport) continue;
      const ts = new Date(activity.startAt).getTime();
      for (const tag of activity.tags) {
        const current = counts.get(tag) ?? { count: 0, last: 0 };
        counts.set(tag, { count: current.count + 1, last: Math.max(current.last, ts) });
      }
    }
    const ranked = [...counts.entries()]
      .sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)
      .map(([tag]) => tag);
    const manual = manualTagsFor(kind, sport).filter((tag) => !counts.has(tag));
    return [...ranked, ...manual].slice(0, 16);
  }, [kind, sport]);
  const [raceName, setRaceName] = useState(
    linkedEditingEvent?.name ?? editing?.race?.eventName ?? '',
  );
  const [venue, setVenue] = useState(editing?.locationName ?? '');
  const refereeRecordEmpty = isRefereeRace && !(
    [raceName, subEvent, homeTeam, awayTeam, venue, journal].some((value) => value.trim()) ||
    parseMinutes(matchFirst) || parseMinutes(matchSecond) || parseDuration(duration) ||
    (!hideRefereeMetrics && [distance, avgHr, maxHr, calories].some(parseNumber))
  );
  const [shortcutTick, setShortcutTick] = useState(0);
  const [shortcutEdit, setShortcutEdit] = useState<ShortcutField | null>(null);
  const divisionGroups = useMemo(() => refereeDivisionShortcutGroups(events, allActivities()), [events, shortcutTick]);
  const nameMatches = events.filter((event) => event.name.trim() === raceName.trim());
  const divisionEventKey = refereeDivisionEventKey(raceName, eventId || (nameMatches.length === 1 ? nameMatches[0].id : undefined));
  const divisionOptions = divisionGroups.find((group) => group.key === divisionEventKey)?.entries ?? [];
  const shortcuts = useMemo(
    () =>
      isRace
        ? raceShortcutsFor(sport)
        : { events: [], venues: [], matchTimes: [], teams: [], subEvents: [] },
    [isRace, sport, shortcutTick],
  );
  const teamShortcutEntries = useMemo<RaceShortcutEntry[]>(() => {
    const savedByName = new Map(shortcuts.teams.map((entry) => [entry.name, entry]));
    const seen = new Set<string>();
    const merged: RaceShortcutEntry[] = [];
    for (const name of eventTeamSuggestions) {
      if (seen.has(name)) continue;
      seen.add(name);
      merged.push(savedByName.get(name) ?? { name, lastUsedAt: '', pinned: false });
    }
    for (const entry of shortcuts.teams) {
      if (seen.has(entry.name)) continue;
      seen.add(entry.name);
      merged.push(entry);
    }
    return merged;
  }, [eventTeamSuggestions, shortcuts]);
  const [strengthParts, setStrengthParts] = useState<StrengthBodyPart[]>(
    () => editingStrength?.bodyParts ?? [],
  );
  const [strengthGroup, setStrengthGroup] = useState<StrengthBodyGroup>(() => {
    if (editingStrength?.bodyParts?.length) return groupOfPart(editingStrength.bodyParts[0]);
    if (editingStrength?.sessionType) return LEGACY_GROUP[editingStrength.sessionType] ?? 'upper';
    return 'upper';
  });
  const [customExercises, setCustomExercises] = useState<CustomExercise[]>(() =>
    loadCustomExercises(),
  );
  const customIds = useMemo(
    () => new Set(customExercises.map((exercise) => exercise.id)),
    [customExercises],
  );
  const [strengthError, setStrengthError] = useState<string | null>(null);
  const [exerciseDrafts, setExerciseDrafts] = useState<ExerciseDraft[]>(() =>
    (editingStrength?.exercises ?? []).map((exercise) => {
      const def =
        findGymExercise(exercise.name) ??
        (exercise.nameEn ? findGymExercise(exercise.nameEn) : undefined);
      const customMatch = exercise.bodyPart
        ? customExercises.find(
            (custom) =>
              custom.bodyPart === exercise.bodyPart &&
              custom.name.toLowerCase() === exercise.name.trim().toLowerCase(),
          )
        : undefined;
      return {
        part: exercise.bodyPart ?? def?.parts[0] ?? customMatch?.bodyPart ?? null,
        exerciseId: def?.id ?? customMatch?.id,
        custom: !def && !customMatch,
        name: exercise.name,
        nameEn: exercise.nameEn ?? def?.en,
        targetsZh: exercise.targetsZh ?? def?.targetsZh,
        targetsEn: exercise.targetsEn ?? def?.targetsEn,
        measure: resolveExerciseMeasure(exercise),
        feeling: exercise.feeling ?? null,
        sets: exercise.sets.map((set) => ({
          reps: set.reps != null && set.reps > 0 ? String(set.reps) : '',
          duration: set.durationSec != null && set.durationSec > 0 ? String(set.durationSec) : '',
          weight: set.weightKg != null ? String(set.weightKg) : '',
        })),
      };
    }),
  );
  const [score, setScore] = useState(
    editingFootball?.score ? `${editingFootball.score.us} : ${editingFootball.score.them}` : '',
  );

  const title = isRace
    ? `${t('add.raceTitle')} · ${t(`sports.${sport}`)}`
    : `${t('add.trainingTitle')} · ${t(`sports.${sport}`)}`;
  const today = new Date();
  const dateLabel = new Intl.DateTimeFormat(i18n.language, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(today);
  const stubDate = `${String(today.getMonth() + 1).padStart(2, '0')}.${String(
    today.getDate(),
  ).padStart(2, '0')}`;

  function toggleTag(tag: string) {
    setTags((prev) => {
      const list = prev.split(/[,，\s]+/).filter(Boolean);
      const next = list.includes(tag) ? list.filter((item) => item !== tag) : [...list, tag];
      return next.join(', ');
    });
  }

  function toggleImprovement(item: string) {
    setImprovements((prev) =>
      prev.includes(item) ? prev.filter((v) => v !== item) : prev.length < 5 ? [...prev, item] : prev,
    );
  }

  function selectSport(next: SportType) {
    if (next === sport) return;
    setSport(next);
    setRaceTypeKey(next === 'referee' && matchDefaults ? `referee_${matchDefaults.format}` : null);
    setShortcutEdit(null);
  }

  function selectKind(next: ActivityKind) {
    setKind(next);
    const unavailable = next === 'race' ? !RACE_SPORTS.includes(sport) : sport === 'referee';
    if (unavailable) {
      setSport('running');
      setRaceTypeKey(null);
    }
  }

  function updateSplit(index: number, key: keyof SplitRow, value: string) {
    setSplits((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  function pinShortcut(field: ShortcutField, name: string) {
    toggleRaceShortcutPin(sport, field, name);
    setShortcutTick((value) => value + 1);
  }

  function syncActualTime(first: string, second: string) {
    if (actualTimeTouched) return;
    const total = (parseMinutes(first) ?? 0) + (parseMinutes(second) ?? 0);
    setDuration(total > 0 ? durationInput(total) : '');
  }

  function applyMatchTime(value: string) {
    const [first = '', second = ''] = value.split('+');
    setMatchFirst(first.trim());
    setMatchSecond(second.trim());
    setHalvesEdited([true, true]);
    syncActualTime(first.trim(), second.trim());
  }

  function applyRefereeDefaults(event: RefereeEvent | undefined, division: string, eventChanged = false) {
    const defaults = event ? refereeMatchDefaults(event, division) : undefined;
    if (defaults && (eventChanged || defaults.format !== matchDefaults?.format)) {
      setRaceTypeKey(`referee_${defaults.format}`);
    }
    const first = halvesEdited[0] ? matchFirst : refereeHalfMinutesText(defaults?.matchFirstHalfSec);
    const second = halvesEdited[1] ? matchSecond : refereeHalfMinutesText(defaults?.matchSecondHalfSec);
    setMatchFirst(first);
    setMatchSecond(second);
    if (!editing) syncActualTime(first, second);
  }

  function setMainEvent(value: string) {
    setRaceName(value);
    const matched = selectedEvent?.name.trim() === value.trim()
      ? selectedEvent
      : events.find((entry) => entry.name.trim() === value.trim());
    const nextKey = refereeDivisionEventKey(value, matched?.id);
    if (nextKey !== divisionEventKey) {
      const options = divisionGroups.find((group) => group.key === nextKey)?.entries ?? [];
      const division = options.length === 1 ? options[0].name : '';
      setSubEvent(division);
      applyRefereeDefaults(matched, division, true);
    } else if (matched && matched.id !== eventId) {
      applyRefereeDefaults(matched, subEvent, true);
    }
    setEventId(matched?.id ?? '');
  }

  function selectDivision(division: string) {
    setSubEvent(division);
    if (selectedEvent) applyRefereeDefaults(selectedEvent, division);
  }

  function resumeRefereeDraft() {
    if (!savedDraft) return;
    const event = events.find((entry) => entry.id === savedDraft.eventId);
    setEventId(event?.id ?? '');
    setRaceName(event?.name ?? savedDraft.eventName);
    setRaceTypeKey(savedDraft.raceType);
    setRefereeRole(savedDraft.role);
    setSubEvent(savedDraft.subEvent);
    setHomeTeam(savedDraft.homeTeam);
    setAwayTeam(savedDraft.awayTeam);
    setVenue(savedDraft.venue);
    setDate(savedDraft.date);
    setMatchFirst(savedDraft.firstHalf);
    setMatchSecond(savedDraft.secondHalf);
    setHalvesEdited(savedDraft.halvesEdited ?? [Boolean(savedDraft.firstHalf), Boolean(savedDraft.secondHalf)]);
    setDuration(savedDraft.duration);
    setActualTimeTouched(savedDraft.actualTimeTouched);
    setDistance(savedDraft.distance);
    setAvgHr(savedDraft.avgHr);
    setMaxHr(savedDraft.maxHr);
    setCalories(savedDraft.calories);
    setRpe(savedDraft.rpe);
    setFeeling(savedDraft.feeling);
    setJournal(savedDraft.journal);
    setTags(savedDraft.tags);
    setRefereeSaveAttempted(false);
    setDraftStatus(null);
    setActiveDraftId(savedDraft.id);
  }

  function handleSaveDraft() {
    const draft = {
      id: uuidv4(), eventId, eventName: raceName, raceType, role: refereeRoleValue,
      subEvent, homeTeam, awayTeam, venue, date, firstHalf: matchFirst, secondHalf: matchSecond, halvesEdited,
      duration, actualTimeTouched, distance, avgHr, maxHr, calories, rpe, feeling, journal, tags,
    };
    if (!saveRefereeMatchDraft(draft)) {
      setDraftStatus('error');
      return;
    }
    setSavedDraft(draft);
    setActiveDraftId(draft.id);
    setRefereeSaveAttempted(false);
    setDraftStatus('saved');
  }

  function renderShortcuts(
    field: ShortcutField,
    entries: RaceShortcutEntry[],
    onPick: (name: string) => void,
    query: string,
  ) {
    if (entries.length === 0) return null;
    const editing = shortcutEdit === field;
    const keyword = editing ? '' : query.trim().toLowerCase();
    const visible = keyword
      ? entries.filter((entry) => entry.name.toLowerCase().includes(keyword))
      : entries;
    if (visible.length === 0) return null;
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {visible.slice(0, 8).map((entry) => (
          <Chip
            key={entry.name}
            active={editing ? entry.pinned : false}
            onClick={() => (editing ? pinShortcut(field, entry.name) : onPick(entry.name))}
            className="max-w-full"
          >
            {(entry.pinned || editing) && (
              <Pin size={10} strokeWidth={2} className="shrink-0" aria-hidden />
            )}
            <span className="truncate">{entry.name}</span>
          </Chip>
        ))}
        <button
          type="button"
          onClick={() => setShortcutEdit(editing ? null : field)}
          className="ml-0.5 text-[11px] text-text-3 underline-offset-2 transition-colors hover:text-text hover:underline"
        >
          {editing ? t('add.shortcutDone') : t('add.shortcutManage')}
        </button>
      </div>
    );
  }

  const [exerciseOrder, setExerciseOrder] = useState<ExerciseOrder>(() => loadExerciseOrder());

  const exercisePartOptions = useMemo(() => {
    const selected = new Set<StrengthBodyPart>(strengthParts);
    for (const draft of exerciseDrafts) {
      if (draft.part) selected.add(draft.part);
    }
    return ALL_PARTS.filter((part) => selected.has(part));
  }, [strengthParts, exerciseDrafts]);

  function toggleStrengthPart(part: StrengthBodyPart) {
    setStrengthParts((prev) =>
      prev.includes(part) ? prev.filter((value) => value !== part) : [...prev, part],
    );
  }

  function addExercise() {
    setExerciseDrafts((prev) => [
      ...prev,
      {
        part: strengthParts[0] ?? null,
        custom: false,
        name: '',
        measure: 'reps',
        feeling: null,
        sets: [{ reps: '', duration: '', weight: '' }],
      },
    ]);
  }

  function selectExercisePart(index: number, part: StrengthBodyPart | null) {
    if (exerciseDrafts[index]?.custom) {
      updateExercise(index, { part });
      return;
    }
    updateExercise(index, {
      part,
      exerciseId: undefined,
      custom: false,
      name: '',
      nameEn: undefined,
      targetsZh: undefined,
      targetsEn: undefined,
      measure: 'reps',
    });
  }

  function selectExercise(index: number, exerciseId: string) {
    if (exerciseId === '__custom') {
      updateExercise(index, {
        exerciseId: undefined,
        custom: true,
        part: null,
        name: '',
        nameEn: undefined,
        targetsZh: undefined,
        targetsEn: undefined,
        measure: 'reps',
      });
      return;
    }
    const custom = customExercises.find((exercise) => exercise.id === exerciseId);
    if (custom) {
      updateExercise(index, {
        exerciseId: custom.id,
        custom: false,
        part: custom.bodyPart,
        name: custom.name,
        nameEn: undefined,
        targetsZh: undefined,
        targetsEn: undefined,
        measure: custom.measure,
      });
      return;
    }
    const def = GYM_EXERCISES.find((exercise) => exercise.id === exerciseId);
    if (!def) {
      updateExercise(index, {
        exerciseId: undefined,
        custom: false,
        name: '',
        nameEn: undefined,
        targetsZh: undefined,
        targetsEn: undefined,
        measure: 'reps',
      });
      return;
    }
    updateExercise(index, {
      exerciseId: def.id,
      custom: false,
      name: exerciseName(def, i18n.language),
      nameEn: def.en,
      targetsZh: def.targetsZh,
      targetsEn: def.targetsEn,
      measure: def.measure ?? 'reps',
    });
  }

  function customDraftIncomplete(draft: ExerciseDraft): boolean {
    if (!draft.custom) return false;
    const started =
      draft.name.trim().length > 0 ||
      draft.sets.some((set) => set.reps.trim() !== '' || set.duration.trim() !== '');
    return started && (!draft.name.trim() || !draft.part);
  }

  function reorderExercises(part: StrengthBodyPart, ids: string[]) {
    setExerciseOrder(saveExerciseOrder(part, ids));
  }

  function removeCustomFromLibrary(id: string) {
    setCustomExercises(removeCustomExercise(id));
    setExerciseDrafts((prev) =>
      prev.map((draft) =>
        draft.exerciseId === id ? { ...draft, exerciseId: undefined, custom: true } : draft,
      ),
    );
    setStrengthError(null);
  }

  function removeExercise(index: number) {
    setExerciseDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  function updateExercise(index: number, patch: Partial<ExerciseDraft>) {
    setStrengthError(null);
    setExerciseDrafts((prev) =>
      prev.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)),
    );
  }

  function toggleExerciseFeeling(index: number, feeling: ExerciseFeeling) {
    setExerciseDrafts((prev) =>
      prev.map((draft, i) =>
        i === index ? { ...draft, feeling: draft.feeling === feeling ? null : feeling } : draft,
      ),
    );
  }

  function addSet(index: number) {
    setExerciseDrafts((prev) =>
      prev.map((draft, i) =>
        i === index
          ? { ...draft, sets: [...draft.sets, { reps: '', duration: '', weight: '' }] }
          : draft,
      ),
    );
  }

  function removeSet(index: number, setIndex: number) {
    setExerciseDrafts((prev) =>
      prev.map((draft, i) =>
        i === index && draft.sets.length > 1
          ? { ...draft, sets: draft.sets.filter((_, si) => si !== setIndex) }
          : draft,
      ),
    );
  }

  function updateSet(index: number, setIndex: number, key: keyof ExerciseSetDraft, value: string) {
    setExerciseDrafts((prev) =>
      prev.map((draft, i) =>
        i === index
          ? {
              ...draft,
              sets: draft.sets.map((set, si) => (si === setIndex ? { ...set, [key]: value } : set)),
            }
          : draft,
      ),
    );
  }

  function handleSave() {
    if (sameTeam || refereeRecordEmpty) {
      setRefereeSaveAttempted(true);
      return;
    }
    if (sport === 'strength' && exerciseDrafts.some(customDraftIncomplete)) {
      setStrengthError(t('add.customExerciseRequired'));
      return;
    }
    setStrengthError(null);
    const timestamp = new Date().toISOString();
    const durationSec = parseDuration(duration);
    const distanceM = hideRefereeMetrics ? undefined : parseDistanceM(distance);
    const avgPaceSecPerKm =
      distanceM && durationSec ? Math.round(durationSec / (distanceM / 1000)) : undefined;
    const selectedRaceType = raceTypes.find((rt) => rt.key === raceType);
    const mainEventName = isRefereeRace
      ? selectedEvent?.name.trim() || raceName.trim()
      : raceName.trim();
    const fallbackEventName = `${t(`sports.${sport}`)} · ${t('common.race')}`;
    const resolvedEventName = mainEventName || fallbackEventName;
    const subEventValue = isRefereeRace ? subEvent.trim() : '';
    const raceTitle = isRefereeRace
      ? refereeEventTitle(resolvedEventName, subEventValue)
      : resolvedEventName;
    const effectiveEventId = isRefereeRace ? (selectedEvent?.id ?? '') : '';
    const matchFirstHalfSec = parseMinutes(matchFirst);
    const matchSecondHalfSec = parseMinutes(matchSecond);
    const scoreParts = score.split(':').map((part) => Number.parseInt(part.trim(), 10));
    const hasScore = scoreParts.length === 2 && scoreParts.every(Number.isFinite);

    const splitRows = splits.flatMap((row, index) => {
      const splitDistance = parseDistanceM(row.distance);
      const splitDuration = parseDuration(row.time);
      if (!splitDistance && !splitDuration) return [];
      return [
        {
          index: index + 1,
          distanceM: splitDistance ?? 0,
          durationSec: splitDuration,
          avgHr: parseNumber(row.hr),
          avgPaceSecPerKm:
            splitDistance && splitDuration
              ? Math.round(splitDuration / (splitDistance / 1000))
              : undefined,
        },
      ];
    });

    const strengthExercises: ExerciseSet[] = exerciseDrafts.flatMap((draft) => {
      const name = draft.name.trim();
      if (!name) return [];
      const sets = draft.sets.flatMap((set) => {
        const entry = buildSetEntry(draft.measure, set);
        return entry ? [entry] : [];
      });
      if (sets.length === 0) return [];
      return [
        {
          name,
          nameEn: draft.nameEn,
          bodyPart: draft.part ?? undefined,
          targetsZh: draft.targetsZh,
          targetsEn: draft.targetsEn,
          measure: draft.measure,
          sets,
          feeling: draft.feeling ?? undefined,
        },
      ];
    });
    const strengthBodyParts = strengthParts.length
      ? strengthParts
      : Array.from(
          new Set(
            strengthExercises
              .map((exercise) => exercise.bodyPart)
              .filter((part): part is StrengthBodyPart => part != null),
          ),
        );
    const totalSets = strengthExercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
    const totalVolumeKg = computeTotalVolumeKg(strengthExercises);

    let nextCustomExercises = customExercises;
    for (const draft of exerciseDrafts) {
      if (!draft.custom || !draft.part) continue;
      const name = draft.name.trim();
      const hasValidSet = draft.sets.some((set) => buildSetEntry(draft.measure, set) != null);
      if (!name || !hasValidSet) continue;
      nextCustomExercises = addCustomExercise(name, draft.part, draft.measure).exercises;
    }
    if (nextCustomExercises !== customExercises) setCustomExercises(nextCustomExercises);

    const sportData: SportData =
      sport === 'running'
        ? {
            sport: 'running',
            data: {
              workoutType: workoutType as RunningData['workoutType'],
              surface: surface as RunningData['surface'],
              splits: splitRows,
            },
          }
        : sport === 'football'
          ? {
              sport: 'football',
              data: {
                ...(hasScore ? { score: { us: scoreParts[0], them: scoreParts[1] } } : {}),
                splits: splitRows,
              },
            }
          : sport === 'referee'
            ? {
                sport: 'referee',
                data: {
                  format: refereeFormat,
                  role: refereeRoleValue,
                  matchFirstHalfSec,
                  matchSecondHalfSec,
                  homeTeam: homeTeam.trim() || undefined,
                  awayTeam: awayTeam.trim() || undefined,
                  subEvent: subEventValue || undefined,
                },
              }
            : sport === 'strength'
              ? {
                  sport: 'strength',
                  data: {
                    bodyParts: strengthBodyParts.length ? strengthBodyParts : undefined,
                    exercises: strengthExercises,
                    totalSets,
                    totalVolumeKg: totalVolumeKg > 0 ? totalVolumeKg : undefined,
                  } satisfies StrengthData,
                }
              : sport === 'hiking'
                ? { sport: 'hiking', data: {} }
                : { sport: 'other', data: {} };

    const activity: Activity = {
      ...(editing ?? {}),
      id: editing?.id ?? uuidv4(),
      kind,
      sport,
      title: isRace ? raceTitle : editing?.title,
      startAt: new Date(`${date || localDateInput()}T00:00:00`).toISOString(),
      durationSec,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      source: editing?.source ?? 'manual',
      locationName: sport === 'referee' ? venue.trim() || undefined : editing?.locationName,
      distanceM,
      metrics: {
        avgHr: sport === 'strength' || hideRefereeMetrics ? undefined : parseNumber(avgHr),
        maxHr: hideRefereeMetrics ? undefined : parseNumber(maxHr),
        caloriesKcal: hideRefereeMetrics ? undefined : parseNumber(calories),
        avgPaceSecPerKm,
        trainingLoad: sport === 'strength' ? computeStrengthLoad(rpe, totalSets) : undefined,
      },
      perceivedExertion: rpe,
      feeling: feelingFromScore(feeling),
      performanceRating: isRace && sport !== 'referee' ? performance : undefined,
      fatigueLevel: isRace && sport !== 'referee' ? fatigue : undefined,
      trainingValue: isRace && sport !== 'referee' ? trainingValue : undefined,
      autoGenerated: false,
      notes: journal.trim() || undefined,
      tags: tags.split(/[,，\s]+/).filter(Boolean),
      improvementAreas:
        isRace && sport !== 'referee' ? improvements.map((item) => t(`improvements.${item}`)) : [],
      gearIds: editing?.gearIds ?? [],
      sportData,
      race: isRace
        ? {
            ...(editing?.race ?? {}),
            eventName: isRefereeRace ? resolvedEventName : raceTitle,
            importance: editing?.race?.importance ?? 1,
          }
        : undefined,
      raceType: isRace && raceType ? raceType : undefined,
      raceTypeLabel: isRace
        ? i18n.language === 'zh'
          ? selectedRaceType?.labelZh
          : selectedRaceType?.labelEn
        : undefined,
      createdAt: editing?.createdAt ?? timestamp,
      updatedAt: timestamp,
      schemaVersion: 1,
    };

    saveActivity(activity);
    if (isRefereeRace) {
      assignActivityToEvent(activity.id, effectiveEventId || null, allActivities());
      if (activeDraftId) clearRefereeMatchDraft(activeDraftId);
    } else if (linkedEditingEvent) {
      assignActivityToEvent(activity.id, null);
    }
    if (isRace) {
      if (raceType) recordRaceTypeSelection(sport, raceType);
      recordRaceShortcut(sport, {
        eventName: isRefereeRace ? mainEventName : raceName,
        eventId: effectiveEventId || undefined,
        venue,
        matchTime:
          sport === 'referee' && matchFirstHalfSec != null && matchSecondHalfSec != null
            ? `${matchFirst.trim()}+${matchSecond.trim()}`
            : undefined,
        teams:
          sport === 'referee'
            ? [homeTeam, awayTeam].map((team) => team.trim()).filter(Boolean)
            : undefined,
        subEvent: isRefereeRace ? subEventValue || undefined : undefined,
      });
    }
    if (editing && isRefereeRace) {
      if (navigationState?.fromRaceDetail) navigate(-1);
      else navigate(`/race/${editing.id}`, { replace: true });
    } else {
      navigate(editing ? `/activity/${editing.id}` : '/');
    }
  }

  return (
    <div className="pb-4">
      <div className="mb-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t('common.back')}
          className="touch-target flex h-8 w-8 items-center justify-center rounded-[2px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
        >
          <ChevronLeft size={18} strokeWidth={1.8} />
        </button>
        <span className="micro">
          {isRace ? t('home.racePassLabel') : t('home.passLabel')} · {t('home.passDraft')}
        </span>
      </div>

      <section className="mb-3 overflow-hidden rounded-[2px] border border-border bg-surface-raised">
        <div className="flex items-stretch">
          <div className="flex items-center px-4 py-4">
            <SportIcon sport={sport} size={46} plate />
          </div>
          <div className="min-w-0 flex-1 py-4 pr-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[22px] font-semibold leading-tight tracking-[-0.01em] text-text">
                {title}
              </h1>
              {isRace && (
                <span className="rounded-[2px] bg-[#E4572E] px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.06em] text-[#14161A]">
                  {t('common.race')}
                </span>
              )}
              {editing && (
                <span className="rounded-[2px] border border-border px-1.5 py-0.5 font-mono text-[11px] tracking-[0.06em] text-text-3">
                  {t('activity.edit')}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-text-3">
              <span>{dateLabel}</span>
              <span>{t(`sports.${sport}`)}</span>
              <span>{isRace ? t('record.race') : t('record.training')}</span>
            </div>
          </div>
          <div className="hidden w-[120px] flex-col justify-between border-l border-dashed border-border bg-surface p-3 md:flex">
            <div>
              <div className="micro">{t('home.passDate')}</div>
              <div className="mt-1.5 text-[20px] font-semibold leading-none text-text mono">
                {stubDate}
              </div>
            </div>
            <div className="font-mono text-[11px] text-text-3">{t('home.passDraft')}</div>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3">
        <FormSection title={t('add.recordTypeAndSport')} columns={2}>
          <div>
            <span className="field-label">{t('add.recordType')}</span>
            <div className="flex flex-wrap gap-1.5">
              <Chip active={!isRace} onClick={() => selectKind('training')}>
                {t('record.training')}
              </Chip>
              <Chip active={isRace} tone="alert" onClick={() => selectKind('race')}>
                {t('record.race')}
              </Chip>
            </div>
          </div>
          <div>
            <span className="field-label">{t('add.sport')}</span>
            <div className="flex flex-wrap gap-1.5">
              {SPORTS.filter((entry) =>
                isRace ? RACE_SPORTS.includes(entry.sport) : entry.sport !== 'referee',
              ).map((entry) => (
                  <Chip
                    key={entry.sport}
                    active={sport === entry.sport}
                    disabled={!entry.enabled}
                    dotColor={`var(${sportColorVar(entry.sport)})`}
                    title={entry.enabled ? undefined : t('common.comingSoon')}
                    onClick={() => entry.enabled && selectSport(entry.sport)}
                  >
                    {t(`sports.${entry.sport}`)}
                  </Chip>
                ))}
            </div>
          </div>
        </FormSection>

        {isRefereeRace && !editing && savedDraft && !activeDraftId && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <p className="text-[12px] text-text-2">{t('add.refereeDraftAvailable')}</p>
            <button type="button" className="btn-secondary" onClick={resumeRefereeDraft}>
              {t('add.resumeRefereeDraft')}
            </button>
          </div>
        )}

        {isRace && (
          <FormSection title={t('add.raceDetail')} columns={2} dotColor="var(--alert)">
            <div className="sm:col-span-2">
              <Field
                label={sport === 'referee' ? t('add.eventMain') : t('add.raceName')}
                hint={sport === 'referee' ? t('add.eventLinkHint') : undefined}
              >
                {sport === 'referee' ? (
                  <EventNameCombobox
                    value={raceName}
                    onChange={setMainEvent}
                    suggestions={eventNameSuggestions}
                    placeholder={t('add.eventMainPlaceholder')}
                    ariaLabel={t('add.eventMain')}
                  />
                ) : (
                  <TextInput
                    value={raceName}
                    onChange={(e) => setRaceName(e.target.value)}
                    placeholder={
                      sport === 'football'
                        ? i18n.language === 'zh'
                          ? '城东联赛 第 7 轮'
                          : 'Eastside League — Round 7'
                        : i18n.language === 'zh'
                          ? '海湾半程马拉松'
                          : 'Bay Half Marathon'
                    }
                  />
                )}
              </Field>
              {renderShortcuts(
                'events',
                shortcuts.events,
                sport === 'referee' ? setMainEvent : setRaceName,
                raceName,
              )}
            </div>
            {sport === 'referee' && (
              <div className="sm:col-span-2">
                <Field
                  label={t('add.subEvent')}
                  hint={t(raceName.trim()
                    ? selectedEvent ? 'add.linkedDivisionHint' : 'add.subEventHint'
                    : 'add.divisionNeedsEvent')}
                  optional
                  optionalLabel={t('common.optional')}
                >
                  {raceName.trim() ? (
                    <EventNameCombobox
                      key={divisionEventKey}
                      value={subEvent}
                      onChange={selectDivision}
                      suggestions={divisionOptions.map((division) => division.name)}
                      suggestionsLabel={t('add.showDivisions')}
                      emptyText={t('add.noDivisions')}
                      placeholder={t('add.subEventPlaceholder')}
                      ariaLabel={t('add.subEvent')}
                    />
                  ) : (
                    <TextInput
                      value={subEvent}
                      disabled
                      placeholder={t('add.subEventPlaceholder')}
                    />
                  )}
                </Field>
              </div>
            )}
            {sport === 'referee' && (
              <>
                <div>
                  <Field
                    label={t('add.homeTeam')}
                    optional
                    optionalLabel={t('common.optional')}
                  >
                    <TextInput
                      value={homeTeam}
                      onChange={(e) => setHomeTeam(e.target.value)}
                      placeholder={t('add.homeTeamPlaceholder')}
                    />
                  </Field>
                  {renderShortcuts('teams', teamShortcutEntries, setHomeTeam, homeTeam)}
                </div>
                <div>
                  <Field
                    label={t('add.awayTeam')}
                    optional
                    optionalLabel={t('common.optional')}
                  >
                    <TextInput
                      value={awayTeam}
                      onChange={(e) => setAwayTeam(e.target.value)}
                      placeholder={t('add.awayTeamPlaceholder')}
                      aria-invalid={sameTeam || undefined}
                      aria-describedby={sameTeam ? 'referee-away-team-error' : undefined}
                    />
                  </Field>
                  {sameTeam && (
                    <p id="referee-away-team-error" role="alert" className="mt-1 text-[11.5px] text-danger">
                      {t('add.refereeSameTeam')}
                    </p>
                  )}
                  {renderShortcuts('teams', teamShortcutEntries, setAwayTeam, awayTeam)}
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <Field label={t('add.matchLocation')} optional optionalLabel={t('common.optional')}>
                <TextInput
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder={
                    i18n.language === 'zh'
                      ? '城东体育中心 2 号场'
                      : 'Eastside Sports Center — Pitch 2'
                  }
                />
              </Field>
              {renderShortcuts('venues', shortcuts.venues, setVenue, venue)}
            </div>
            {sport === 'referee' && (
              <div className="sm:col-span-2">
                <Field label={t('add.matchTime')} optional optionalLabel={t('common.optional')}>
                  <div className="flex items-center gap-1.5">
                    <TextInput
                      value={matchFirst}
                      onChange={(e) => {
                        setMatchFirst(e.target.value);
                        setHalvesEdited([true, halvesEdited[1]]);
                        syncActualTime(e.target.value, matchSecond);
                      }}
                      inputMode="decimal"
                      placeholder="45"
                      aria-label={t('add.firstHalf')}
                      className="flex-1"
                    />
                    <span className="shrink-0 text-[12px] text-text-3">+</span>
                    <TextInput
                      value={matchSecond}
                      onChange={(e) => {
                        setMatchSecond(e.target.value);
                        setHalvesEdited([halvesEdited[0], true]);
                        syncActualTime(matchFirst, e.target.value);
                      }}
                      inputMode="decimal"
                      placeholder="45"
                      aria-label={t('add.secondHalf')}
                      className="flex-1"
                    />
                  </div>
                </Field>
                {renderShortcuts(
                  'matchTimes',
                  shortcuts.matchTimes,
                  applyMatchTime,
                  matchFirst || matchSecond ? `${matchFirst}+${matchSecond}` : '',
                )}
              </div>
            )}
            {raceTypes.length > 0 && (
              <div className="sm:col-span-2">
                <span className="field-label">{t('add.raceType')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {raceTypes.map((rt) => (
                    <Chip
                      key={rt.key}
                      active={raceType === rt.key}
                      onClick={() => setRaceTypeKey(rt.key)}
                    >
                      {i18n.language === 'zh' ? rt.labelZh : rt.labelEn}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            {sport === 'referee' && (
              <div className="sm:col-span-2">
                <span className="field-label">{t('add.refereeRole')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {refereeRoleOptions.map((role) => (
                    <Chip
                      key={role}
                      active={refereeRoleValue === role}
                      onClick={() => setRefereeRole(role)}
                    >
                      {t(`refereeRoles.${role}`)}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            {sport === 'running' && (
              <>
                <Field label={t('add.bib')}>
                  <TextInput />
                </Field>
                <Field label={t('add.chipTime')}>
                  <TextInput placeholder="1:38:42" />
                </Field>
                <Field label={t('add.gunTime')}>
                  <TextInput placeholder="1:39:40" />
                </Field>
                <Field label={t('add.overallRank')}>
                  <TextInput inputMode="numeric" />
                </Field>
                <Field label={t('add.categoryRank')}>
                  <TextInput inputMode="numeric" />
                </Field>
                <Field label={t('add.fieldSize')}>
                  <TextInput inputMode="numeric" />
                </Field>
                <Field label={t('add.weather')} className="sm:col-span-2">
                  <TextInput placeholder="14°C · 多云 · 湿度 62%" />
                </Field>
                <Field label={t('add.course')} className="sm:col-span-2">
                  <TextInput placeholder={t('common.optional')} />
                </Field>
                <Field label={t('add.mental')} className="sm:col-span-2">
                  <TextArea rows={2} />
                </Field>
                <Field label={t('add.mistakes')} className="sm:col-span-2">
                  <TextArea rows={2} />
                </Field>
                <Field label={t('add.nutrition')} className="sm:col-span-2">
                  <TextArea rows={2} />
                </Field>
              </>
            )}

            {sport === 'football' && (
              <>
                <Field label={t('add.ourTeam')}>
                  <TextInput placeholder="北岸" />
                </Field>
                <Field label={t('add.opponent')}>
                  <TextInput placeholder="城东 FC" />
                </Field>
                <Field label={t('add.score')}>
                  <TextInput
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                    placeholder="3 : 2"
                  />
                </Field>
                <Field label={t('add.position')}>
                  <Select
                    value={position}
                    onChange={setPosition}
                    ariaLabel={t('add.position')}
                    options={(['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as const).map(
                      (pos) => ({ value: pos, label: t(`positions.${pos}`) }),
                    )}
                  />
                </Field>
                <Field label={t('add.goals')}>
                  <TextInput type="number" inputMode="numeric" defaultValue={0} />
                </Field>
                <Field label={t('add.assists')}>
                  <TextInput type="number" inputMode="numeric" defaultValue={0} />
                </Field>
                <Field label={t('add.minutesPlayed')}>
                  <TextInput type="number" inputMode="numeric" defaultValue={40} />
                </Field>
                <Field label={t('add.cards')}>
                  <TextInput placeholder="0 / 0" />
                </Field>
                <Field label={t('add.keyEvents')} className="sm:col-span-2">
                  <TextArea rows={2} />
                </Field>
              </>
            )}

            {sport !== 'referee' && (
              <>
                <div className="grid grid-cols-1 gap-4 border-t border-border-soft pt-3 sm:col-span-2 sm:grid-cols-3">
                  <RatingScale
                    label={t('add.performanceRating')}
                    value={performance}
                    onChange={setPerformance}
                    minLabel={t('feelings.bad')}
                    maxLabel={t('feelings.great')}
                  />
                  <RatingScale
                    label={t('add.fatigue')}
                    value={fatigue}
                    onChange={setFatigue}
                    minLabel="1"
                    maxLabel="10"
                  />
                  <RatingScale
                    label={t('add.trainingValue')}
                    value={trainingValue}
                    onChange={setTrainingValue}
                    minLabel="1"
                    maxLabel="10"
                  />
                </div>
                <div className="sm:col-span-2">
                  <span className="field-label">{t('add.improvementAreas')}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {IMPROVEMENTS.map((item) => (
                      <Chip
                        key={item}
                        active={improvements.includes(item)}
                        onClick={() => toggleImprovement(item)}
                      >
                        {t(`improvements.${item}`)}
                      </Chip>
                    ))}
                  </div>
                </div>
              </>
            )}
          </FormSection>
        )}

        <FormSection title={t('add.basicInfo')} columns={2}>
          <Field label={t('add.date')}>
            <DatePicker value={date} onChange={setDate} ariaLabel={t('add.date')} />
          </Field>
          {sport !== 'strength' && (
            <Field label={sport === 'referee' ? t('add.actualTime') : t('add.duration')}>
              <TextInput
                type="text"
                inputMode="numeric"
                value={duration}
                onChange={(e) => {
                  setDuration(e.target.value);
                  setActualTimeTouched(true);
                }}
                placeholder={
                  sport === 'referee' ? '1:30:00' : sport === 'football' ? '40:00' : '48:20'
                }
              />
            </Field>
          )}
          {sport !== 'strength' && !hideRefereeMetrics && (
            <Field
              label={sport === 'referee' ? t('add.refereeDistance') : t('add.distance')}
              optional
              optionalLabel={t('common.optional')}
            >
              <TextInput
                type="text"
                inputMode="decimal"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                placeholder={
                  sport === 'football' ? '8.4 km' : sport === 'referee' ? '9.2 km' : '8.02 km'
                }
              />
            </Field>
          )}
          {sport === 'running' && (
            <Field label={t('add.avgPace')} optional optionalLabel={t('common.optional')}>
              <TextInput type="text" placeholder="5'11&quot;/km" />
            </Field>
          )}
          {sport === 'hiking' && (
            <Field label={t('add.avgSpeed')} optional optionalLabel={t('common.optional')}>
              <TextInput type="text" inputMode="decimal" placeholder="4.8 km/h" />
            </Field>
          )}
          {(sport === 'running' || sport === 'hiking') && (
            <Field label={t('add.fastest1k')} optional optionalLabel={t('common.optional')}>
              <TextInput type="text" placeholder="4'34&quot;" />
            </Field>
          )}
          {sport !== 'strength' && !hideRefereeMetrics && (
            <Field label={t('add.avgHr')} optional optionalLabel={t('common.optional')}>
              <TextInput
                type="number"
                inputMode="numeric"
                value={avgHr}
                onChange={(e) => setAvgHr(e.target.value)}
                placeholder="148"
              />
            </Field>
          )}
          {sport === 'running' && (
            <Field label={t('add.maxHr')} optional optionalLabel={t('common.optional')}>
              <TextInput
                type="number"
                inputMode="numeric"
                value={maxHr}
                onChange={(e) => setMaxHr(e.target.value)}
                placeholder="176"
              />
            </Field>
          )}
          {sport === 'hiking' && (
            <Field label={t('add.elevationGain')} optional optionalLabel={t('common.optional')}>
              <TextInput type="number" inputMode="numeric" placeholder="620 m" />
            </Field>
          )}
          {sport !== 'strength' && !hideRefereeMetrics && (
            <Field label={t('add.calories')} optional optionalLabel={t('common.optional')}>
              <TextInput
                type="number"
                inputMode="numeric"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                placeholder="486 kcal"
              />
            </Field>
          )}
        </FormSection>

        {sport === 'running' && !isRace && (
          <FormSection title={t('add.workoutType')} columns={1} dotColor="var(--sport-running)">
            <div className="flex flex-wrap gap-1.5">
              {WORKOUT_TYPES.map((wt) => (
                <Chip key={wt} active={workoutType === wt} onClick={() => setWorkoutType(wt)}>
                  {t(`workoutTypes.${wt}`)}
                </Chip>
              ))}
            </div>
            <div>
              <span className="field-label">{t('add.surface')}</span>
              <div className="flex flex-wrap gap-1.5">
                {(['road', 'track', 'trail', 'treadmill', 'mixed'] as const).map((s) => (
                  <Chip key={s} active={surface === s} onClick={() => setSurface(s)}>
                    {t(`surfaces.${s}`)}
                  </Chip>
                ))}
              </div>
            </div>
          </FormSection>
        )}

        {sport === 'strength' && (
          <FormSection title={t('sports.strength')} columns={1} dotColor="var(--sport-strength)">
            <div>
              <span className="field-label">{t('add.bodyGroup')}</span>
              <SegmentedControl
                options={STRENGTH_GROUPS.map((group) => ({
                  value: group,
                  label: t(`strengthGroups.${group}`),
                }))}
                value={strengthGroup}
                onChange={setStrengthGroup}
                ariaLabel={t('add.bodyGroup')}
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="field-label mb-0">{t('add.bodyPart')}</span>
                <span className="text-[11px] text-text-3 num">
                  {t('add.selectedParts', { count: strengthParts.length })}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GROUP_PARTS[strengthGroup].map((part) => (
                  <Chip
                    key={part}
                    active={strengthParts.includes(part)}
                    onClick={() => toggleStrengthPart(part)}
                  >
                    {t(`strengthBodyParts.${part}`)}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="field-label mb-0">{t('add.exercises')}</span>
                {exerciseDrafts.length > 0 && (
                  <span className="text-[11px] text-text-3 num">
                    {t('add.exerciseSummary', {
                      exercises: exerciseDrafts.filter((draft) => draft.name.trim()).length,
                      sets: exerciseDrafts.reduce(
                        (sum, draft) =>
                          sum +
                          draft.sets.filter(
                            (set) => buildSetEntry(draft.measure, set) != null,
                          ).length,
                        0,
                      ),
                    })}
                  </span>
                )}
              </div>
              {exerciseDrafts.length === 0 ? (
                <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-text-3">
                  {t('add.exercisesEmpty')}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {exerciseDrafts.map((draft, index) => (
                    <div
                      key={index}
                      className="rounded-[3px] border border-border bg-surface px-2.5 py-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 shrink-0 font-mono text-[11px] text-text-3">
                          {index + 1}
                        </span>
                        <Select
                          value={draft.part ?? ''}
                          onChange={(value) =>
                            selectExercisePart(index, (value || null) as StrengthBodyPart | null)
                          }
                          ariaLabel={t('add.exerciseBodyPart')}
                          wrapperClassName="w-[42%] shrink"
                          className="h-8 px-1.5 text-[11.5px]"
                          options={[
                            { value: '', label: t('add.selectBodyPart') },
                            ...exercisePartOptions.map((part) => ({
                              value: part,
                              label: t(`strengthBodyParts.${part}`),
                            })),
                          ]}
                        />
                        <Select
                          value={draft.custom ? '__custom' : draft.exerciseId ?? ''}
                          onChange={(value) => selectExercise(index, value)}
                          disabled={!draft.part}
                          ariaLabel={t('add.pickExercise')}
                          wrapperClassName="flex-1"
                          className="h-8 px-1.5 text-[12px]"
                          options={[
                            { value: '', label: t('add.pickExercise') },
                            ...(draft.part
                              ? orderedExercisesForPart(
                                  draft.part,
                                  exerciseOrder,
                                  customExercisesForPart(customExercises, draft.part).map(
                                    toGymExerciseDef,
                                  ),
                                ).map((exercise) => ({
                                  value: exercise.id,
                                  label: exerciseName(exercise, i18n.language),
                                  reorderable: true,
                                  badge: customIds.has(exercise.id)
                                    ? t('add.customExerciseTag')
                                    : undefined,
                                  onRemove: customIds.has(exercise.id)
                                    ? () => removeCustomFromLibrary(exercise.id)
                                    : undefined,
                                }))
                              : []),
                            { value: '__custom', label: t('add.customExercise') },
                          ]}
                          onReorder={(values) => {
                            if (draft.part) reorderExercises(draft.part, values);
                          }}
                          reorderLabel={t('add.reorderExercise')}
                          removeLabel={t('add.removeCustomExercise')}
                        />
                        <button
                          type="button"
                          aria-label={t('common.delete')}
                          onClick={() => removeExercise(index)}
                          className="touch-target flex h-8 w-8 shrink-0 items-center justify-center rounded text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
                        >
                          <Trash2 size={13} strokeWidth={1.8} />
                        </button>
                      </div>
                      {draft.custom && (
                        <div className="mt-2 flex flex-col gap-1 pl-5">
                          <div className="flex items-center gap-1.5">
                            <span className="w-[4.5rem] shrink-0 text-[11px] text-text-3">
                              {t('add.customExerciseName')} *
                            </span>
                            <TextInput
                              value={draft.name}
                              onChange={(e) => updateExercise(index, { name: e.target.value })}
                              placeholder={t('add.customExerciseName')}
                              aria-label={t('add.customExerciseName')}
                              className="h-8 flex-1 text-[12.5px]"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-[4.5rem] shrink-0 text-[11px] text-text-3">
                              {t('add.exerciseMeasure')}
                            </span>
                            <Chip
                              active={draft.measure === 'reps'}
                              onClick={() => updateExercise(index, { measure: 'reps' })}
                              className="h-6 px-1.5 text-[11px]"
                            >
                              {t('add.measureReps')}
                            </Chip>
                            <Chip
                              active={draft.measure === 'duration'}
                              onClick={() => updateExercise(index, { measure: 'duration' })}
                              className="h-6 px-1.5 text-[11px]"
                            >
                              {t('add.measureDuration')}
                            </Chip>
                          </div>
                          <p className="text-[11px] text-text-3">{t('add.customExerciseHint')}</p>
                          {customDraftIncomplete(draft) && (
                            <p className="text-[11px] text-danger">
                              {t('add.customExerciseRequired')}
                            </p>
                          )}
                        </div>
                      )}
                      {!draft.custom && draft.exerciseId && customIds.has(draft.exerciseId) && (
                        <div className="mt-1 pl-5">
                          <span className="tag text-[11px]">{t('add.customExerciseTag')}</span>
                        </div>
                      )}
                      {!draft.custom && draft.name && (draft.nameEn || draft.targetsZh) && (
                        <div className="mt-1 flex flex-wrap gap-x-2 pl-5 text-[11px] text-text-3">
                          {draft.nameEn && <span>{draft.nameEn}</span>}
                          {i18n.language.startsWith('en')
                            ? draft.targetsEn && <span>{draft.targetsEn}</span>
                            : draft.targetsZh && <span>{draft.targetsZh}</span>}
                        </div>
                      )}
                      <div className="mt-2 flex items-start gap-1.5 pl-5">
                        <span className="shrink-0 self-center text-[11px] text-text-3">
                          {t('add.exerciseFeeling')}
                        </span>
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                          {EXERCISE_FEELINGS.map((feeling) => (
                            <Chip
                              key={feeling}
                              active={draft.feeling === feeling}
                              onClick={() => toggleExerciseFeeling(index, feeling)}
                              className="h-6 px-1.5 text-[11px]"
                            >
                              {t(`exerciseFeelings.${feeling}`)}
                            </Chip>
                          ))}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-col gap-1 pl-5">
                        <div className="flex items-center gap-1.5 text-[11px] text-text-3">
                          <span className="w-6 shrink-0">{t('add.set')}</span>
                          <span className="flex-1">
                            {draft.measure === 'duration' ? t('add.setDuration') : t('add.reps')}
                          </span>
                          <span className="flex-1">{t('add.weightKg')}</span>
                          <span className="w-7 shrink-0" />
                        </div>
                        {draft.sets.map((set, setIndex) => (
                          <div key={setIndex} className="flex items-center gap-1.5">
                            <span className="w-6 shrink-0 font-mono text-[11px] text-text-3">
                              {setIndex + 1}
                            </span>
                            {draft.measure === 'duration' ? (
                              <TextInput
                                value={set.duration}
                                onChange={(e) =>
                                  updateSet(index, setIndex, 'duration', e.target.value)
                                }
                                inputMode="numeric"
                                placeholder="45"
                                aria-label={`${t('add.setDuration')} ${setIndex + 1}`}
                                className="h-7 flex-1 px-1.5 text-[11.5px]"
                              />
                            ) : (
                              <TextInput
                                value={set.reps}
                                onChange={(e) =>
                                  updateSet(index, setIndex, 'reps', e.target.value)
                                }
                                inputMode="numeric"
                                placeholder="5"
                                aria-label={`${t('add.reps')} ${setIndex + 1}`}
                                className="h-7 flex-1 px-1.5 text-[11.5px]"
                              />
                            )}
                            <TextInput
                              value={set.weight}
                              onChange={(e) =>
                                updateSet(index, setIndex, 'weight', e.target.value)
                              }
                              inputMode="decimal"
                              placeholder="90"
                              aria-label={`${t('add.weightKg')} ${setIndex + 1}`}
                              className="h-7 flex-1 px-1.5 text-[11.5px]"
                            />
                            <button
                              type="button"
                              aria-label={t('common.delete')}
                              disabled={draft.sets.length <= 1}
                              onClick={() => removeSet(index, setIndex)}
                              className="touch-target flex h-7 w-7 shrink-0 items-center justify-center rounded text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <X size={12} strokeWidth={1.8} />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => addSet(index)}
                        className="touch-target ml-5 mt-1.5 inline-flex items-center gap-1 text-[11px] text-text-3 transition-colors hover:text-text"
                      >
                        <Plus size={12} strokeWidth={1.8} />
                        {t('add.addSet')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={addExercise}
                disabled={strengthParts.length === 0}
                className="btn-secondary mt-2 h-8 px-2.5 text-[11.5px] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus size={13} strokeWidth={1.8} />
                {t('add.addExercise')}
              </button>
              {strengthParts.length === 0 && (
                <p className="mt-1 text-[11px] text-text-3">{t('add.bodyPartHint')}</p>
              )}
              {strengthError && <p className="mt-1 text-[11px] text-danger">{strengthError}</p>}
            </div>
          </FormSection>
        )}

        {SPLIT_SPORTS.includes(sport) && (
          <FormSection title={t('add.splits')} columns={1}>
            {splits.length === 0 ? (
              <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-text-3">
                {t('add.splitsEmpty')}
              </div>
            ) : (
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[440px] border-collapse text-[11.5px]">
                  <thead>
                    <tr className="border-b border-border-soft text-left text-[11px] text-text-3">
                      <th className="w-9 py-1.5 pr-1 font-medium">{t('add.splitIndex')}</th>
                      <th className="py-1.5 pr-1 font-medium">{t('add.splitDistance')}</th>
                      <th className="py-1.5 pr-1 font-medium">{t('add.splitTime')}</th>
                      <th className="py-1.5 pr-1 font-medium">
                        {sport === 'hiking' ? t('add.splitSpeed') : t('add.splitPace')}
                      </th>
                      <th className="py-1.5 pr-1 font-medium">{t('add.splitHr')}</th>
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody>
                    {splits.map((row, index) => (
                      <tr key={index} className="border-b border-border-soft last:border-0">
                        <td className="py-1 pr-1 text-text-3 num">{index + 1}</td>
                        {(['distance', 'time', 'pace', 'hr'] as const).map((key) => (
                          <td key={key} className="py-1 pr-1">
                            <TextInput
                              value={row[key]}
                              onChange={(e) => updateSplit(index, key, e.target.value)}
                              aria-label={`${t('add.splits')} ${index + 1} ${key}`}
                              className="h-7 px-1.5 text-[11.5px]"
                            />
                          </td>
                        ))}
                        <td className="py-1">
                          <button
                            type="button"
                            aria-label={t('common.delete')}
                            onClick={() => setSplits((prev) => prev.filter((_, i) => i !== index))}
                            className="touch-target flex h-7 w-7 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text"
                          >
                            <Trash2 size={13} strokeWidth={1.8} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                setSplits((prev) => [...prev, { distance: '', time: '', pace: '', hr: '' }])
              }
              className="btn-secondary h-8 self-start px-2.5 text-[11.5px]"
            >
              <Plus size={13} strokeWidth={1.8} />
              {t('add.addSplit')}
            </button>
          </FormSection>
        )}

        <FormSection title={t('add.intensityAndFeeling')} columns={2}>
          <RatingScale
            label={t('add.rpe')}
            value={rpe}
            onChange={setRpe}
            minLabel="1"
            maxLabel="10"
            heat
          />
          <RatingScale
            label={t('add.feeling')}
            value={feeling}
            onChange={setFeeling}
            minLabel={t('feelings.awful')}
            maxLabel={t('feelings.great')}
            feel
          />
        </FormSection>

        <FormSection
          title={sport === 'referee' ? t('add.refereeLog') : t('add.journal')}
          columns={1}
        >
          <Field label={sport === 'referee' ? t('add.refereeLog') : t('add.journal')}>
            <TextArea
              rows={5}
              value={journal}
              onChange={(e) => setJournal(e.target.value)}
              placeholder={
                sport === 'referee'
                  ? t('add.refereeLogPlaceholder')
                  : t('add.journalPlaceholder')
              }
            />
          </Field>
        </FormSection>

        <FormSection
          title={t('add.tags')}
          columns={1}
          description={t('add.tagsHint')}
        >
          <TextInput
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder={t('add.tagsPlaceholder')}
          />
          {existingTags.length > 0 && (
            <div>
              <span className="field-label">{t('add.tagSuggestions')}</span>
              <div className="flex flex-wrap gap-1.5">
                {existingTags.map((tag) => (
                  <Chip
                    key={tag}
                    active={selectedTags.includes(tag)}
                    onClick={() => toggleTag(tag)}
                  >
                    {tag}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </FormSection>
      </div>

      <div className="sticky bottom-0 z-20 mt-4 -mx-4 space-y-1.5 border-t border-border bg-bg/95 px-4 pb-[calc(10px_+_env(safe-area-inset-bottom,0px))] pt-2.5 backdrop-blur md:-mx-6 md:px-6">
        {feeWarning && <p role="status" className="text-[11.5px] text-alert-text">{t(`refereeEvents.${feeWarning}`)}</p>}
        {isRefereeRace && refereeSaveAttempted && (sameTeam || refereeRecordEmpty) && (
          <p role="alert" className="text-[11.5px] text-danger">
            {t(sameTeam ? 'add.refereeSameTeam' : 'add.refereeRecordEmpty')}
          </p>
        )}
        {isRefereeRace && draftStatus && (
          <p role="status" className={draftStatus === 'error' ? 'text-[11.5px] text-danger' : 'text-[11.5px] text-text-2'}>
            {t(draftStatus === 'saved' ? 'add.refereeDraftSaved' : 'add.refereeDraftError')}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-secondary flex-1" onClick={() => navigate(-1)}>
            {t('common.cancel')}
          </button>
          {isRefereeRace && !editing && (
            <button type="button" className="btn-secondary flex-1" onClick={handleSaveDraft}>
              {t(savedDraft && !activeDraftId ? 'add.replaceRefereeDraft' : 'add.saveRefereeDraft')}
            </button>
          )}
          <button type="button" className="btn-primary flex-[2]" onClick={handleSave}>
            {editing ? t('add.saveChanges') : t('add.saveRecord')}
          </button>
        </div>
      </div>
    </div>
  );
}
