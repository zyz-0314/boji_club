import type { AthleteProfile, EffectiveRecord, SportType } from '@/core/models/profile';
import { BUILTIN_RACE_TYPES } from '@/core/models/raceTypes';
import { formatDuration } from '@/core/utils/format';
import { goalsForCoach } from './goals';
import { profileIsEmpty } from './normalize';
import { todayKey } from './validation';

const SPORT_LABELS: Record<SportType, string> = {
  running: '跑步',
  football: '足球',
  referee: '足球裁判',
  strength: '力量',
  cycling: '骑行',
  hiking: '徒步',
  other: '其他',
};

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function bodyLine(profile: AthleteProfile, now: Date): string | undefined {
  const body = profile.body;
  if (!body) return undefined;
  const bits: string[] = [];
  if (body.birthYear) {
    const age = now.getFullYear() - body.birthYear;
    bits.push(`${body.birthYear} 年生（约 ${age} 岁）`);
  }
  if (body.heightCm) bits.push(`${body.heightCm} cm`);
  if (body.weightKg) bits.push(`${body.weightKg} kg`);
  if (body.restingHr) bits.push(`静息 ${body.restingHr}`);
  if (body.maxHr) bits.push(`最大 ${body.maxHr}`);
  return bits.length ? bits.join('，') : undefined;
}

function identityLine(profile: AthleteProfile): string | undefined {
  const bits: string[] = [];
  if (profile.nickname) bits.push(profile.nickname);
  if (profile.primarySport) bits.push(`主项 ${SPORT_LABELS[profile.primarySport]}`);
  if (profile.secondarySports?.length) {
    bits.push(`兼项 ${profile.secondarySports.map((sport) => SPORT_LABELS[sport]).join('、')}`);
  }
  if (profile.trainingDays?.length) {
    bits.push(`每周 ${profile.trainingDays.length} 天（${profile.trainingDays.map((day) => WEEKDAY_LABELS[day]).join('、')}）`);
  } else if (profile.weeklyTrainingDays) {
    bits.push(`每周 ${profile.weeklyTrainingDays} 天`);
  }
  return bits.length ? bits.join('，') : undefined;
}

function recordTarget(record: EffectiveRecord): string {
  switch (record.metric) {
    case 'time':
      return formatDuration(record.value);
    case 'rating':
      return `自评 ${record.value}`;
    case 'weight':
      return `${record.value} kg`;
    case 'distance':
      return `${(record.value / 1000).toFixed(2)} km`;
    default:
      return record.manual?.unit ? `${record.value} ${record.manual.unit}` : String(record.value);
  }
}

function recordLabel(record: EffectiveRecord): string {
  const builtin = BUILTIN_RACE_TYPES.find(
    (type) => type.sport === record.sport && type.key === record.metricKey,
  );
  return builtin?.labelZh ?? record.label;
}

function recordsLine(records: EffectiveRecord[]): string | undefined {
  const visible = records.filter((record) => !record.hidden).slice(0, 5);
  if (!visible.length) return undefined;
  return visible
    .map((record) => {
      const source = [record.achievedOn, record.eventName].filter(Boolean).join(' ');
      return `${recordLabel(record)} ${recordTarget(record)}${source ? `（${source}）` : ''}`;
    })
    .join('；');
}

function goalsLine(profile: AthleteProfile, today: string): string | undefined {
  const goals = goalsForCoach(profile.goals ?? [], today);
  if (!goals.length) return undefined;
  return goals
    .map((goal) => {
      const bits = [
        goal.targetDate,
        goal.title,
        goal.raceType ? goal.raceTypeLabel ?? goal.raceType : undefined,
        goal.target.kind === 'time' ? formatDuration(goal.target.seconds) : goal.target.text,
        goal.raceType ? '目标赛事' : undefined,
      ].filter(Boolean);
      return bits.join(' · ');
    })
    .join('；');
}

/**
 * Compact profile block injected into every request. Keeps the sample under
 * roughly 300 tokens: identity one line, body one line, up to three current
 * goals and five personal records.
 */
export function buildAthleteProfileBlock(
  profile: AthleteProfile,
  records: EffectiveRecord[] = [],
  style?: string,
  now = new Date(),
): string {
  const visibleRecords = records.filter((record) => !record.hidden);
  if (profileIsEmpty(profile) && !visibleRecords.length) {
    return `## 运动员档案
用户尚未填写运动档案。不要编造其目标、身体数据、限制或个人纪录；需要时先追问，或说明缺少哪些信息。`;
  }

  const today = todayKey(now);
  const lines: string[] = ['## 运动员档案'];
  const identity = identityLine(profile);
  if (identity) lines.push(`- 档案：${identity}`);
  const body = bodyLine(profile, now);
  if (body) lines.push(`- 身体：${body}`);
  const goals = goalsLine(profile, today);
  if (goals) lines.push(`- 当前目标：${goals}`);
  if (profile.constraints) {
    lines.push(`- 训练限制：${profile.constraints.slice(0, 200)}`);
  }
  const recordsText = recordsLine(visibleRecords);
  if (recordsText) lines.push(`- 个人纪录：${recordsText}`);
  if (style) lines.push(`- 教练风格：${style}`);

  lines.push(
    '以上为档案摘要。身体数据只用于强度与负荷语境，不得用于诊断、评判体型或建议减重；目标代表用户意图，不代表已达成。',
  );
  return lines.join('\n');
}
