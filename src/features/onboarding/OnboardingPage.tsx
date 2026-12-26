import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Check, KeyRound, Languages, UserRound } from 'lucide-react';
import type { SportType } from '@/core/models/activity';
import type { WeekdayIndex } from '@/core/models/profile';
import { loadProfile, saveProfile } from '@/core/profile/store';
import { loadCoachSettings, PROVIDER_PRESETS, saveCoachSettings } from '@/core/ai/settings';
import { useUiStore } from '@/core/theme/theme';
import { Field, TextInput } from '@/shared/components/Field';
import { Select } from '@/shared/components/Select';
import { Chip } from '@/shared/components/Chip';
import { WeekdayPicker } from '@/shared/components/WeekdayPicker';
import { cn } from '@/shared/cn';

export function OnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const [profile] = useState(() => loadProfile());
  const [step, setStep] = useState(0);
  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [primarySport, setPrimarySport] = useState<SportType>(
    profile.primarySport ?? 'running',
  );
  const [trainingDays, setTrainingDays] = useState<WeekdayIndex[]>(
    profile.trainingDays ?? [],
  );
  const [provider, setProvider] = useState(() => loadCoachSettings().provider || 'deepseek');
  const [apiKey, setApiKey] = useState('');

  const steps = [
    {
      title: t('onboarding.languageTitle'),
      description: t('onboarding.languageDesc'),
      icon: Languages,
    },
    {
      title: t('onboarding.profileTitle'),
      description: t('onboarding.profileDesc'),
      icon: UserRound,
    },
    {
      title: t('onboarding.aiTitle'),
      description: t('onboarding.aiDesc'),
      icon: KeyRound,
    },
    {
      title: t('onboarding.readyTitle'),
      description: t('onboarding.readyDesc'),
      icon: Check,
    },
  ];

  const current = steps[step];
  const isLast = step === steps.length - 1;

  const next = () => {
    if (step === 1) {
      saveProfile({
        ...profile,
        nickname: nickname.trim() || undefined,
        primarySport,
        trainingDays,
      });
    }
    if (step === 2) {
      const key = apiKey.trim();
      if (key) {
        const preset = PROVIDER_PRESETS[provider];
        saveCoachSettings({
          ...loadCoachSettings(),
          provider,
          ...(preset ? { baseUrl: preset.baseUrl, model: preset.model } : {}),
          apiKey: key,
        });
      }
    }
    if (isLast) navigate('/');
    else setStep((value) => value + 1);
  };

  const skip = () => setStep((value) => value + 1);

  return (
    <div className="flex min-h-dvh flex-col bg-bg px-4 py-6">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="mb-8 flex items-center gap-2">
          <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded bg-accent text-[11px] font-bold text-white">
            B
          </span>
          <span className="text-[12.5px] font-semibold text-text">{t('common.appName')}</span>
        </div>

        <div className="mb-6 flex gap-1">
          {steps.map((s, i) => (
            <span
              key={s.title}
              className={cn('h-[3px] flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-2')}
            />
          ))}
        </div>

        <div className="panel my-auto w-full p-5">
          <span className="mb-4 inline-flex h-8 w-8 items-center justify-center rounded-md bg-accent-muted text-accent-text">
            <current.icon size={16} strokeWidth={1.8} />
          </span>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.015em] text-text">
            {current.title}
          </h1>
          <p className="mb-5 mt-1 text-[12.5px] leading-relaxed text-text-2">{current.description}</p>

          {step === 0 && (
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'zh', label: '中文' },
                  { value: 'en', label: 'English' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLanguage(opt.value)}
                  className={cn(
                    'flex h-14 items-center justify-center rounded-md border text-[13px] font-medium transition-colors',
                    language === opt.value
                      ? 'border-accent bg-accent-muted text-text'
                      : 'border-border bg-surface-raised text-text-2 hover:border-text-3 hover:text-text',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-3.5">
              <Field label={t('profile.nickname')}>
                <TextInput
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder={t('profile.nicknamePlaceholder')}
                  maxLength={20}
                />
              </Field>
              <div>
                <span className="field-label">{t('profile.primarySport')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {(['running', 'football', 'strength', 'hiking'] as const).map((sport) => (
                    <Chip
                      key={sport}
                      active={primarySport === sport}
                      onClick={() => setPrimarySport(sport)}
                    >
                      {t(`sports.${sport}`)}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <span className="field-label">{t('profile.trainingDays')}</span>
                <WeekdayPicker
                  value={trainingDays}
                  onChange={setTrainingDays}
                  label={t('profile.trainingDays')}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-text-3">
                {t('onboarding.profileLater')}
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-3.5">
              <Field label={t('settings.provider')}>
                <Select
                  value={provider}
                  onChange={setProvider}
                  ariaLabel={t('settings.provider')}
                  options={[
                    { value: 'openai', label: 'OpenAI' },
                    { value: 'deepseek', label: 'DeepSeek' },
                    { value: 'qwen', label: 'Qwen' },
                    { value: 'anthropic', label: 'Anthropic' },
                    { value: 'custom', label: 'Custom' },
                  ]}
                />
              </Field>
              <Field label={t('settings.apiKey')}>
                <TextInput
                  type="password"
                  placeholder="sk-••••••••"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </Field>
              <p className="text-[11px] leading-relaxed text-text-3">
                {t('settings.apiKeyStorageHint')}
              </p>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-success/10 text-success">
                <Check size={20} strokeWidth={1.8} />
              </span>
              <p className="max-w-[30ch] text-[12.5px] leading-relaxed text-text-2">
                {t('onboarding.readyDesc')}
              </p>
              <p className="text-[11px] text-text-3 num">
                {primarySport
                  ? trainingDays.length
                    ? t('onboarding.profileSummary', {
                        sport: t(`sports.${primarySport}`),
                        count: trainingDays.length,
                      })
                    : t(`sports.${primarySport}`)
                  : t('onboarding.profileSummaryEmpty')}
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-1.5">
          {step > 0 && !isLast && (
            <button type="button" onClick={skip} className="btn-ghost">
              {t('onboarding.skip')}
            </button>
          )}
          <button type="button" onClick={next} className="btn-primary flex-1">
            {isLast ? t('onboarding.finish') : t('onboarding.next')}
          </button>
        </div>
      </div>
    </div>
  );
}
