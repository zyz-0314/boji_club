import type { AthleteGoal, AthleteProfile, ManualRecord } from '@/core/models/profile';

export type ProfileField =
  | 'nickname'
  | 'secondarySports'
  | 'constraints'
  | 'birthYear'
  | 'heightCm'
  | 'weightKg'
  | 'restingHr'
  | 'maxHr';

export type ProfileErrors = Partial<Record<ProfileField, string>>;
export type GoalField = 'title' | 'target' | 'targetDate' | 'note';
export type GoalErrors = Partial<Record<GoalField, string>>;
export type RecordField = 'label' | 'value' | 'achievedOn' | 'note' | 'detail' | 'unit';
export type RecordErrors = Partial<Record<RecordField, string>>;

export function todayKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isInteger(value: number): boolean {
  return Number.isInteger(value);
}

export function validateProfile(profile: AthleteProfile, now = new Date()): ProfileErrors {
  const errors: ProfileErrors = {};
  const body = profile.body ?? {};

  if ((profile.nickname ?? '').trim().length > 20) {
    errors.nickname = 'profile.errors.nicknameTooLong';
  }
  if ((profile.secondarySports?.length ?? 0) > 3) {
    errors.secondarySports = 'profile.errors.tooManySecondary';
  }
  if ((profile.constraints ?? '').length > 200) {
    errors.constraints = 'profile.errors.constraintsTooLong';
  }

  if (body.birthYear != null) {
    if (
      !isInteger(body.birthYear) ||
      body.birthYear < 1940 ||
      body.birthYear > now.getFullYear() - 10
    ) {
      errors.birthYear = 'profile.errors.birthYearRange';
    }
  }
  if (body.heightCm != null) {
    if (!isInteger(body.heightCm) || body.heightCm < 100 || body.heightCm > 250) {
      errors.heightCm = 'profile.errors.heightRange';
    }
  }
  if (body.weightKg != null) {
    if (!isFiniteNumber(body.weightKg) || body.weightKg < 30 || body.weightKg > 250) {
      errors.weightKg = 'profile.errors.weightRange';
    }
  }
  if (body.restingHr != null) {
    if (!isInteger(body.restingHr) || body.restingHr < 30 || body.restingHr > 120) {
      errors.restingHr = 'profile.errors.restingHrRange';
    }
  }
  if (body.maxHr != null) {
    if (!isInteger(body.maxHr) || body.maxHr < 100 || body.maxHr > 230) {
      errors.maxHr = 'profile.errors.maxHrRange';
    } else if (body.restingHr != null && body.maxHr <= body.restingHr) {
      errors.maxHr = 'profile.errors.maxHrBelowResting';
    }
  }

  return errors;
}

export function validateGoal(goal: AthleteGoal): GoalErrors {
  const errors: GoalErrors = {};
  const title = goal.title.trim();
  if (!title) errors.title = 'profile.errors.goalNameRequired';
  else if (title.length > 40) errors.title = 'profile.errors.goalNameTooLong';

  if (goal.target.kind === 'time') {
    if (goal.target.seconds < 60 || goal.target.seconds > 86_400) {
      errors.target = 'profile.errors.targetTimeInvalid';
    }
  } else if (!goal.target.text.trim()) {
    errors.target = 'profile.errors.targetTextRequired';
  } else if (goal.target.text.trim().length > 40) {
    errors.target = 'profile.errors.targetTextTooLong';
  }

  if (goal.targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(goal.targetDate)) {
    errors.targetDate = 'profile.errors.targetDateInvalid';
  }
  if ((goal.note ?? '').length > 120) {
    errors.note = 'profile.errors.goalNoteTooLong';
  }
  return errors;
}

export function validateManualRecord(
  record: ManualRecord,
  today = todayKey(),
): RecordErrors {
  const errors: RecordErrors = {};
  const label = record.label.trim();
  if (!label) errors.label = 'profile.errors.recordLabelRequired';
  else if (label.length > 24) errors.label = 'profile.errors.recordLabelTooLong';

  const valueOk =
    isFiniteNumber(record.value) &&
    record.value > 0 &&
    (record.metric !== 'rating' || (record.value >= 1 && record.value <= 10));
  if (!valueOk) errors.value = 'profile.errors.recordValueInvalid';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.achievedOn) || record.achievedOn > today) {
    errors.achievedOn = 'profile.errors.recordDateFuture';
  }
  if ((record.note ?? '').length > 120) errors.note = 'profile.errors.recordNoteTooLong';
  if ((record.detail ?? '').length > 20) errors.detail = 'profile.errors.recordDetailTooLong';
  if ((record.unit ?? '').length > 8) errors.unit = 'profile.errors.recordUnitTooLong';
  return errors;
}

/**
 * Accepts `1:45:00`, `1:45` (hours:minutes) and `43:20` (minutes:seconds).
 * A two-part value with the first part <= 2 is read as hours:minutes, because
 * race targets like 1:45 are far more common than 1m45s results.
 */
export function parseDurationInput(input: string): number | null {
  const cleaned = input.trim().replace(/[^\d:]/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(':');
  if (parts.length < 1 || parts.length > 3 || parts.some((part) => part === '')) return null;
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n) || n < 0 || !Number.isInteger(n))) return null;

  let seconds: number;
  if (numbers.length === 1) {
    seconds = numbers[0] * 60;
  } else if (numbers.length === 2) {
    const [first, second] = numbers;
    if (second >= 60) return null;
    seconds = first <= 2 ? first * 3_600 + second * 60 : first * 60 + second;
  } else {
    const [hours, minutes, secs] = numbers;
    if (minutes >= 60 || secs >= 60) return null;
    seconds = hours * 3_600 + minutes * 60 + secs;
  }
  return seconds > 0 ? seconds : null;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
