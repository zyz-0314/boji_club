import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Database,
  FileUp,
  Footprints,
  Info,
  KeyRound,
  Palette,
  Plug,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag,
  Trophy,
  UserRound,
  Watch,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useUiStore } from '@/core/theme/theme';
import type { ThemeMode } from '@/core/models';
import type { CoachSettings } from '@/core/models/profile';
import { loadCoachSettings, PROVIDER_PRESETS, saveCoachSettings } from '@/core/ai/settings';
import { COACH_PROMPT_VERSION } from '@/core/ai/prompts/coach.v1';
import { testConnection, type TestResult } from '@/core/ai/testConnection';
import { avatarLabel } from '@/core/profile/display';
import { loadProfile } from '@/core/profile/store';
import { allRaceShortcuts, refereeDivisionShortcutGroups } from '@/core/dev/raceShortcuts';
import { allActivities } from '@/core/dev/savedActivities';
import { loadRefereeEvents } from '@/core/refereeEvents/store';
import { listRecordTags } from '@/core/dev/recordTags';
import { resetRaceTypeOrder } from '@/core/raceTypes/store';
import { PageHeader } from '@/shared/components/PageHeader';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { GithubBackupPanel } from './GithubBackupPanel';
import { DataBackupPanel } from './DataBackupPanel';
import { PwaInstallPanel } from './PwaInstallPanel';
import { usePwaInstall } from '@/core/pwa/install';
import { useSyncStatus } from './useSyncStatus';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { SecretInput } from '@/shared/components/SecretInput';
import { Select } from '@/shared/components/Select';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { EmptyState } from '@/shared/components/EmptyState';
import { SportIcon, sportColorVar } from '@/shared/components/SportIcon';
import { ProfilePage } from './profile/ProfilePage';
import { RaceManagePage } from './RaceManagePage';
import { TagManagePage } from './TagManagePage';
import { RaceTypeOrderPage } from './RaceTypeOrderPage';
import { cn } from '@/shared/cn';

const SECTION_KEYS = [
  'profile',
  'recordPrefs',
  'raceTypeOrder',
  'races',
  'tags',
  'ai',
  'importSync',
  'github',
  'gear',
  'appearance',
  'install',
  'data',
  'about',
] as const;

type SectionKey = (typeof SECTION_KEYS)[number];

const COACH_STYLES = [
  'scientific',
  'encouraging',
  'direct',
  'dataDriven',
  'patient',
  'humorous',
  'socratic',
  'concise',
] as const;

function isSectionKey(value: string | undefined): value is SectionKey {
  return !!value && (SECTION_KEYS as readonly string[]).includes(value);
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      {title && <h2 className="micro mb-1.5 px-1">{title}</h2>}
      <div className="panel divide-y divide-border-soft px-3.5">{children}</div>
    </section>
  );
}

function Row({
  icon: Icon,
  title,
  description,
  right,
  onClick,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  right?: ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      {Icon && (
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-surface-2 text-text-2">
          <Icon size={13} strokeWidth={1.8} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-medium text-text">{title}</span>
        {description && (
          <span className="mt-0.5 block text-[11.5px] leading-relaxed text-text-3">
            {description}
          </span>
        )}
      </span>
      {right}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[48px] w-full items-center gap-2.5 py-2 text-left"
      >
        {content}
      </button>
    );
  }
  return <div className="flex min-h-[48px] items-center gap-2.5 py-2">{content}</div>;
}

function NavRow({
  icon,
  title,
  description,
  meta,
  statusTone,
  to,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  meta?: string;
  statusTone?: 'warning' | 'muted';
  to: string;
}) {
  const navigate = useNavigate();
  return (
    <Row
      icon={icon}
      title={title}
      description={description}
      onClick={() => navigate(to)}
      right={
        <>
          {meta && (
            <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-text-3">
              {statusTone && (
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    statusTone === 'warning' ? 'bg-warning' : 'bg-text-3',
                  )}
                  aria-hidden
                />
              )}
              {meta}
            </span>
          )}
          <ChevronRight size={14} strokeWidth={1.8} className="shrink-0 text-text-3" />
        </>
      }
    />
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="touch-target flex shrink-0 items-center justify-center rounded-md"
    >
      <span
        className={cn(
          'relative h-[18px] w-8 rounded-full border transition-colors duration-150 ease-standard',
          checked ? 'border-accent bg-accent' : 'border-border bg-surface-2',
        )}
      >
        <span
          className={cn(
            'absolute left-[2px] top-[2px] h-3 w-3 rounded-full border border-border bg-surface-raised transition-transform duration-150 ease-standard',
            checked ? 'translate-x-[14px]' : 'translate-x-0',
          )}
        />
      </span>
    </button>
  );
}

function SettingsOverview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const language = useUiStore((s) => s.language);
  const coach = loadCoachSettings();
  const coachConfigured = Boolean(coach.apiKey?.trim());
  const profile = loadProfile();
  const nickname = profile.nickname?.trim();
  const initial = avatarLabel(nickname);
  const primarySport = profile.primarySport;
  const sportLabel = primarySport ? t(`sports.${primarySport}`) : t('profile.noSport');
  const raceCount = allRaceShortcuts().reduce(
    (total, group) =>
      total +
      group.events.length +
      group.venues.length +
      group.teams.length,
    0,
  ) + refereeDivisionShortcutGroups(loadRefereeEvents(), allActivities()).reduce(
    (total, event) => total + event.entries.length, 0,
  );
  const tagCount = listRecordTags().length;
  const pwaInstalled = usePwaInstall((s) => s.installed);
  const pwaPromptReady = usePwaInstall((s) => s.promptEvent !== null);
  const syncStatus = useSyncStatus();
  const githubMeta = (() => {
    if (!syncStatus || !syncStatus.enabled) return t('settings.githubDisabledState');
    if (syncStatus.localOnly) return t('settings.githubLocalOnly');
    if (!syncStatus.hasToken) return t('settings.githubNoToken');
    if (syncStatus.syncing) return t('settings.githubSyncing');
    if (syncStatus.error) {
      return t('settings.githubSyncFailed', {
        reason: t(`settings.githubSyncErrors.${syncStatus.error}`),
      });
    }
    const at = syncStatus.lastPushAt ?? syncStatus.lastPullAt;
    return at
      ? t('settings.githubLast', { when: new Date(at).toLocaleString() })
      : t('settings.githubNever');
  })();

  const themeLabel = t(
    theme === 'system'
      ? 'settings.themeSystem'
      : theme === 'light'
        ? 'settings.themeLight'
        : 'settings.themeDark',
  );

  return (
    <div className="pb-6">
      <PageHeader title={t('settings.title')} />

      <button
        type="button"
        onClick={() => navigate('/settings/profile')}
        className="panel mb-5 flex w-full items-center gap-3 px-3.5 py-3 text-left"
      >
        {initial ? (
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] bg-[#14161A] text-[14px] font-semibold text-[#F2F1EC]">
            {initial}
          </span>
        ) : primarySport ? (
          <SportIcon sport={primarySport} size={40} plate />
        ) : (
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] bg-[#14161A] text-[14px] font-semibold text-[#F2F1EC]">
            B
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold text-text">
              {nickname || t('profile.noNickname')}
            </span>
            <span className="tag">{t('settings.localAccount')}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-text-3">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: primarySport
                  ? `var(${sportColorVar(primarySport)})`
                  : 'var(--text-3)',
              }}
              aria-hidden
            />
            <span className="truncate">
              {primarySport
                ? `${sportLabel} · ${t('profile.localDossier')}`
                : t('profile.noSport')}
            </span>
          </span>
        </span>
        <ChevronRight size={14} strokeWidth={1.8} className="shrink-0 text-text-3" />
      </button>

      <Group title={t('settings.groupTraining')}>
        <NavRow
          icon={UserRound}
          title={t('settings.profile')}
          description={t('settings.profileDesc')}
          meta={primarySport ? sportLabel : t('profile.noSport')}
          to="/settings/profile"
        />
        <NavRow
          icon={SlidersHorizontal}
          title={t('settings.recordPrefs')}
          description={t('settings.recordPrefsDesc')}
          to="/settings/recordPrefs"
        />
        <NavRow
          icon={Trophy}
          title={t('settings.raceManagement')}
          description={t('settings.raceManagementDesc')}
          meta={raceCount > 0 ? t('settings.savedCount', { count: raceCount }) : undefined}
          to="/settings/races"
        />
        <NavRow
          icon={Tag}
          title={t('settings.tagManagement')}
          description={t('settings.tagManagementDesc')}
          meta={tagCount > 0 ? t('settings.savedCount', { count: tagCount }) : undefined}
          to="/settings/tags"
        />
      </Group>

      <Group title={t('settings.groupAi')}>
        <NavRow
          icon={Sparkles}
          title={t('settings.ai')}
          description={t('settings.aiDesc')}
          meta={coachConfigured ? (coach.model ?? t('settings.configured')) : t('settings.notConfigured')}
          statusTone={coachConfigured ? undefined : 'warning'}
          to="/settings/ai"
        />
      </Group>

      <Group title={t('settings.groupData')}>
        <NavRow
          icon={CloudDownload}
          title={t('settings.importSync')}
          description={t('settings.importSyncDesc')}
          meta={t('settings.notConnected')}
          statusTone="muted"
          to="/settings/importSync"
        />
        <NavRow
          icon={CloudDownload}
          title={t('settings.githubBackup')}
          description={t('settings.githubBackupDesc')}
          meta={githubMeta}
          statusTone={syncStatus?.error ? 'warning' : 'muted'}
          to="/settings/github"
        />
        <NavRow
          icon={Footprints}
          title={t('settings.gear')}
          description={t('settings.gearDesc')}
          to="/settings/gear"
        />
        <NavRow
          icon={Database}
          title={t('settings.data')}
          description={t('settings.dataDesc')}
          to="/settings/data"
        />
      </Group>

      <Group title={t('settings.groupApp')}>
        <NavRow
          icon={Smartphone}
          title={t('settings.installApp')}
          description={t('settings.installAppDesc')}
          meta={
            pwaInstalled
              ? t('settings.installInstalled')
              : pwaPromptReady
                ? t('settings.installAvailable')
                : undefined
          }
          to="/settings/install"
        />
        <NavRow
          icon={Palette}
          title={t('settings.appearanceLanguage')}
          description={t('settings.appearanceDesc')}
          meta={`${themeLabel} · ${language === 'zh' ? '中文' : 'English'}`}
          to="/settings/appearance"
        />
        <NavRow
          icon={Info}
          title={t('settings.about')}
          description={t('settings.aboutDesc')}
          meta="0.1.0"
          to="/settings/about"
        />
      </Group>

      <p className="px-1 text-[11px] text-text-3">{t('common.previewOnly')}</p>
    </div>
  );
}

function SettingsDetail({ section }: { section: SectionKey }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const [showImprovement, setShowImprovement] = useState(() => {
    try {
      return localStorage.getItem('boji.showImprovement') !== '0';
    } catch {
      return true;
    }
  });
  const [orderResetDone, setOrderResetDone] = useState(false);
  const [corosToken, setCorosToken] = useState('');

  const back = () => navigate('/settings');
  const header = (title: string, description: string) => (
    <PageHeader title={title} description={description} back onBack={back} />
  );

  switch (section) {
    case 'profile':
      return <ProfilePage onBack={back} />;

    case 'recordPrefs':
      return (
        <div className="pb-6">
          {header(t('settings.recordPrefs'), t('settings.recordPrefsDesc'))}
          <Group>
            <Row
              icon={SlidersHorizontal}
              title={t('settings.raceTypeOrder')}
              description={t('settings.raceTypeOrderDesc')}
              right={<ChevronRight size={14} strokeWidth={1.8} className="text-text-3" />}
              onClick={() => navigate('/settings/raceTypeOrder')}
            />
            <Row
              title={t('settings.resetOrder')}
              description={t('settings.resetOrderDesc')}
              right={
                <button
                  type="button"
                  disabled={orderResetDone}
                  onClick={() => {
                    resetRaceTypeOrder();
                    setOrderResetDone(true);
                  }}
                  className="text-[11.5px] text-text-2 hover:text-text disabled:text-text-3"
                >
                  {orderResetDone ? t('settings.orderResetDone') : t('common.reset')}
                </button>
              }
            />
            <Row
              title={t('settings.homeImprovement')}
              right={
                <Toggle
                  checked={showImprovement}
                  onChange={(value) => {
                    setShowImprovement(value);
                    try {
                      localStorage.setItem('boji.showImprovement', value ? '1' : '0');
                    } catch {
                      // storage unavailable; the in-memory toggle still works for this session
                    }
                  }}
                  label={t('settings.homeImprovement')}
                />
              }
            />
          </Group>
        </div>
      );

    case 'raceTypeOrder':
      return <RaceTypeOrderPage onBack={() => navigate('/settings/recordPrefs')} />;

    case 'races':
      return <RaceManagePage onBack={back} />;

    case 'tags':
      return <TagManagePage onBack={back} />;

    case 'ai':
      return <AiSettingsSection />;

    case 'importSync':
      return (
        <div className="pb-6">
          {header(t('settings.importSync'), t('settings.importSyncDesc'))}
          <Group>
            <div className="py-3">
              <div className="mb-1 flex items-center gap-1.5">
                <FileUp size={14} strokeWidth={1.8} className="text-text-2" />
                <h3 className="text-[12.5px] font-medium text-text">{t('import.title')}</h3>
              </div>
              <p className="mb-3 text-[11px] text-text-3">{t('import.subtitle')}</p>
              <div className="flex flex-col items-center gap-2.5 rounded-md border border-dashed border-border px-3 py-5 text-center">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface-2 text-text-2">
                  <FileUp size={16} strokeWidth={1.8} />
                </span>
                <div>
                  <div className="text-[12.5px] font-medium text-text">{t('import.chooseFile')}</div>
                  <p className="mt-1 text-[11px] text-text-3">{t('import.dropHint')}</p>
                </div>
                <div className="flex gap-1.5">
                  {['FIT', 'GPX', 'TCX'].map((ext) => (
                    <span
                      key={ext}
                      className="rounded-[3px] border border-border-soft bg-surface-raised px-1.5 py-px text-[11px] text-text-3"
                    >
                      .{ext.toLowerCase()}
                    </span>
                  ))}
                </div>
                <button type="button" className="btn-primary mt-0.5 h-8 px-2.5 text-[11.5px]">
                  {t('import.browse')}
                </button>
              </div>
              <ol className="mt-3 flex items-center justify-between gap-2 text-[11px] text-text-3">
                {[t('import.stepSelect'), t('import.stepPreview'), t('import.stepSave')].map(
                  (label, i) => (
                    <li key={label} className="flex flex-1 items-center gap-1.5">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-border text-[11px] num">
                        {i + 1}
                      </span>
                      <span className="truncate">{label}</span>
                      {i < 2 && <span className="hidden h-px flex-1 bg-border-soft sm:block" />}
                    </li>
                  ),
                )}
              </ol>
              <div className="mt-3 rounded-md border border-border-soft bg-surface-raised px-2.5 py-2">
                <div className="text-[11.5px] font-medium text-text">{t('import.dedupeTitle')}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-text-3">
                  {t('import.dedupeDesc')}
                </p>
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-text-3">
                <ShieldCheck size={13} strokeWidth={1.8} className="mt-px shrink-0 text-success" />
                {t('import.privacyNote')}
              </p>
            </div>

            <div className="py-3">
              <div className="mb-3 flex items-center gap-1.5">
                <CloudDownload size={14} strokeWidth={1.8} className="text-text-2" />
                <h3 className="text-[12.5px] font-medium text-text">{t('import.corosTitle')}</h3>
                <span className="ml-auto text-[11px] text-text-3">{t('settings.notConnected')}</span>
              </div>
              <div className="grid grid-cols-1 gap-3">
                <Field label={t('settings.endpoint')}>
                  <TextInput placeholder="https://…" />
                </Field>
                <Field label={t('settings.token')}>
                  <SecretInput
                    placeholder="••••••••"
                    value={corosToken}
                    onValueChange={setCorosToken}
                  />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button type="button" className="btn-secondary">
                  <Plug size={14} strokeWidth={1.8} />
                  {t('settings.testConnection')}
                </button>
                <button type="button" className="btn-primary" disabled>
                  {t('settings.syncNow')}
                </button>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-text-3">
                <Info size={13} strokeWidth={1.8} className="mt-px shrink-0" />
                {t('import.corosPending')}
              </p>
            </div>

            <Row
              icon={Watch}
              title={t('settings.lastSync')}
              right={<span className="text-[11.5px] text-text-3">—</span>}
            />
          </Group>
        </div>
      );

    case 'github':
      return <GithubBackupPanel onBack={back} />;

    case 'gear':
      return (
        <div className="pb-6">
          {header(t('settings.gear'), t('settings.gearDesc'))}
          <div className="panel">
            <EmptyState
              icon={Footprints}
              title={t('settings.gearEmpty')}
              description={t('settings.gearDesc')}
              compact
            />
          </div>
          <p className="mt-2 px-1 text-[11px] text-text-3">{t('settings.notWired')}</p>
        </div>
      );

    case 'appearance':
      return (
        <div className="pb-6">
          {header(t('settings.appearanceLanguage'), t('settings.appearanceDesc'))}
          <Group>
            <Row
              icon={Palette}
              title={t('settings.theme')}
              right={
                <SegmentedControl<ThemeMode>
                  ariaLabel={t('settings.theme')}
                  value={theme}
                  onChange={setTheme}
                  options={[
                    { value: 'system', label: t('settings.themeSystem') },
                    { value: 'light', label: t('settings.themeLight') },
                    { value: 'dark', label: t('settings.themeDark') },
                  ]}
                />
              }
            />
            <Row
              title={t('settings.language')}
              right={
                <SegmentedControl
                  ariaLabel={t('settings.language')}
                  value={language}
                  onChange={(v) => setLanguage(v)}
                  options={[
                    { value: 'zh', label: '中文' },
                    { value: 'en', label: 'English' },
                  ]}
                />
              }
            />
          </Group>
        </div>
      );

    case 'install':
      return <PwaInstallPanel onBack={back} />;

    case 'data':
      return <DataBackupPanel onBack={back} />;

    case 'about':
      return (
        <div className="pb-6">
          {header(t('settings.about'), t('settings.aboutDesc'))}
          <Group>
            <Row
              icon={Info}
              title={t('settings.version')}
              right={<span className="text-[11.5px] text-text-3 num">0.1.0</span>}
            />
            <Row
              title={t('settings.promptVersion')}
              right={<span className="text-[11.5px] text-text-3 num">coach.v1 · {COACH_PROMPT_VERSION}</span>}
            />
            <Row title={t('settings.privacy')} description={t('settings.notWired')} />
            <Row title={t('settings.disclaimer')} description={t('settings.notWired')} />
          </Group>
        </div>
      );
  }
}

export function SettingsPage() {
  const { section } = useParams<{ section?: string }>();

  if (isSectionKey(section)) {
    return <SettingsDetail key={section} section={section} />;
  }
  return <SettingsOverview />;
}

const PROVIDER_OPTIONS = [
  'openai',
  'deepseek',
  'qwen',
  'kimi',
  'anthropic',
  'gemini',
  'ollama',
  'custom',
] as const;

const PROVIDER_LABELS: Record<(typeof PROVIDER_OPTIONS)[number], string> = {
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  kimi: 'Kimi',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  ollama: 'Ollama',
  custom: 'Custom',
};

function AiSettingsSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [saved, setSaved] = useState<CoachSettings>(loadCoachSettings);
  const [settings, setSettings] = useState<CoachSettings>(saved);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [pendingExit, setPendingExit] = useState(false);

  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const blocker = useBlocker(dirty);

  useEffect(() => {
    if (blocker.state === 'blocked') setPendingExit(true);
  }, [blocker.state]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(false), 3_000);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const patch = (next: Partial<CoachSettings>) => {
    setSavedNotice(false);
    setSaveError(false);
    setSettings((prev) => ({ ...prev, ...next }));
  };

  const save = () => {
    const next: CoachSettings = { ...settings, apiKey: settings.apiKey?.trim() ?? '' };
    if (!saveCoachSettings(next)) {
      setSaveError(true);
      return;
    }
    setSettings(next);
    setSaved(next);
    setSaveError(false);
    setSavedNotice(true);
  };

  const resetDraft = () => {
    setSettings(saved);
    setSavedNotice(false);
    setSaveError(false);
    setResult(null);
  };

  const settleExit = (confirmed: boolean) => {
    setPendingExit(false);
    if (blocker.state !== 'blocked') return;
    if (confirmed) blocker.proceed();
    else blocker.reset();
  };

  const changeProvider = (provider: string) => {
    const preset = PROVIDER_PRESETS[provider];
    patch(preset ? { provider, baseUrl: preset.baseUrl, model: preset.model } : { provider });
    setResult(null);
  };

  const runTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      setResult(await testConnection(settings));
    } finally {
      setTesting(false);
    }
  };

  const resultText = result
    ? result.ok
      ? t('settings.testOk', { model: result.model ?? settings.model ?? '', ms: result.latencyMs })
      : t(`settings.testErrors.${result.code ?? 'http'}`, {
          status: result.status ?? '',
          detail: result.detail ?? '',
        })
    : null;

  const replyLength = settings.replyLength ?? 3;
  const replyPct = ((replyLength - 1) / 4) * 100;

  return (
    <div className="pb-6">
      <PageHeader
        title={t('settings.ai')}
        description={t('settings.aiDesc')}
        back
        onBack={() => navigate('/settings')}
      />
      <Group>
        <div className="py-3">
          <div className="mb-3 flex items-center gap-1.5 rounded-md bg-surface-2 px-2.5 py-2 text-[11px] text-text-3">
            <KeyRound size={13} strokeWidth={1.8} className="shrink-0" />
            {t('chat.notConfiguredDesc')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('settings.provider')}>
              <Select
                value={settings.provider}
                onChange={changeProvider}
                ariaLabel={t('settings.provider')}
                options={PROVIDER_OPTIONS.map((key) => ({
                  value: key,
                  label: PROVIDER_LABELS[key],
                }))}
              />
            </Field>
            <Field label={t('settings.model')}>
              <TextInput
                placeholder="deepseek-chat"
                value={settings.model ?? ''}
                onChange={(e) => patch({ model: e.target.value })}
              />
            </Field>
            <Field label={t('settings.baseUrl')} className="sm:col-span-2">
              <TextInput
                placeholder="https://api.deepseek.com/v1"
                value={settings.baseUrl ?? ''}
                onChange={(e) => patch({ baseUrl: e.target.value })}
              />
            </Field>
            <Field
              label={t('settings.apiKey')}
              hint={t('settings.apiKeyStorageHint')}
              className="sm:col-span-2"
            >
              <SecretInput
                placeholder="sk-••••••••"
                value={settings.apiKey ?? ''}
                onValueChange={(value) => patch({ apiKey: value })}
              />
            </Field>
            <Field label={t('settings.temperature')} hint={t('settings.temperatureHint')}>
              <TextInput
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={settings.temperature ?? ''}
                onChange={(e) =>
                  patch({ temperature: e.target.value === '' ? undefined : Number(e.target.value) })
                }
              />
            </Field>
            <Field label={t('settings.coachStyle')}>
              <Select
                value={settings.style ?? 'scientific'}
                onChange={(value) => patch({ style: value })}
                ariaLabel={t('settings.coachStyle')}
                options={COACH_STYLES.map((key) => ({
                  value: key,
                  label: t(`coachStyles.${key}`),
                }))}
              />
            </Field>
            <Field
              label={t('settings.replyLength')}
              hint={t('settings.replyLengthHint')}
              className="sm:col-span-2"
            >
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={replyLength}
                  aria-label={t('settings.replyLength')}
                  aria-valuetext={t(`settings.replyLengthLevels.${replyLength}`)}
                  onChange={(e) => patch({ replyLength: Number(e.target.value) })}
                  className="range flex-1"
                  style={
                    {
                      '--range-bg': `linear-gradient(to right, var(--text) ${replyPct}%, var(--surface-2) ${replyPct}%)`,
                    } as CSSProperties
                  }
                />
                <span className="shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-text">
                  {t(`settings.replyLengthLevels.${replyLength}`)}
                </span>
              </div>
            </Field>
          </div>
          <button
            type="button"
            className="btn-secondary mt-3 disabled:opacity-50"
            onClick={runTest}
            disabled={testing}
          >
            {testing ? t('settings.testingConnection') : t('settings.testConnection')}
          </button>
          {resultText && (
            <p
              role="status"
              className={cn('mt-2 text-[11.5px]', result?.ok ? 'text-success' : 'text-danger')}
            >
              {resultText}
            </p>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setAdvancedOpen((open) => !open)}
            aria-expanded={advancedOpen}
            className="flex w-full items-center justify-between gap-3 py-3 text-left"
          >
            <span className="text-[12.5px] font-medium text-text">{t('settings.advanced')}</span>
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              className={cn(
                'shrink-0 text-text-3 transition-transform duration-150 ease-standard',
                advancedOpen && 'rotate-180',
              )}
            />
          </button>
          {advancedOpen && (
            <div className="pb-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('settings.addressAs')} hint={t('settings.addressAsHint')}>
                <TextInput
                  placeholder={t('settings.addressAsPlaceholder')}
                  value={settings.addressAs ?? ''}
                  onChange={(e) => patch({ addressAs: e.target.value })}
                />
              </Field>
              <Field label={t('settings.coachName')} hint={t('settings.coachNameHint')}>
                <TextInput
                  placeholder={t('settings.coachNamePlaceholder')}
                  value={settings.coachName ?? ''}
                  onChange={(e) => patch({ coachName: e.target.value })}
                />
              </Field>
              <Field
                label={t('settings.persona')}
                hint={t('settings.personaHint')}
                className="sm:col-span-2"
              >
                <TextArea
                  rows={3}
                  placeholder={t('settings.personaPlaceholder')}
                  value={settings.persona ?? ''}
                  onChange={(e) => patch({ persona: e.target.value })}
                />
              </Field>
              <Field
                label={t('settings.customInstructions')}
                hint={t('settings.customInstructionsHint')}
                className="sm:col-span-2"
              >
                <TextArea
                  rows={3}
                  placeholder={t('settings.customInstructionsPlaceholder')}
                  value={settings.customInstructions ?? ''}
                  onChange={(e) => patch({ customInstructions: e.target.value })}
                />
              </Field>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-border-soft pt-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-medium text-text">
                  {t('settings.askWhenInsufficient')}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-text-3">
                  {t('settings.askWhenInsufficientDesc')}
                </span>
              </span>
              <Toggle
                checked={settings.askWhenInsufficient ?? true}
                onChange={(value) => patch({ askWhenInsufficient: value })}
                label={t('settings.askWhenInsufficient')}
              />
            </div>
          </div>
          )}
        </div>
      </Group>

      <div className="sticky bottom-[calc(72px_+_env(safe-area-inset-bottom,0px))] z-10 flex items-center justify-between gap-3 rounded-[2px] border border-border bg-surface px-3 py-2 lg:bottom-0">
        <span role="status" className="min-w-0 flex-1 text-[11.5px]">
          {saveError ? (
            <span className="text-danger">{t('settings.saveError')}</span>
          ) : dirty ? (
            <span className="text-text-3">{t('settings.unsavedChanges')}</span>
          ) : savedNotice ? (
            <span className="text-success">{t('settings.saved')}</span>
          ) : null}
        </span>
        {dirty && (
          <button
            type="button"
            onClick={resetDraft}
            className="btn-ghost h-9 shrink-0 px-3 text-[12px]"
          >
            {t('settings.discard')}
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="btn-primary h-9 shrink-0 px-4 text-[12.5px] disabled:opacity-40"
        >
          {t('common.save')}
        </button>
      </div>

      <ConfirmDialog
        open={pendingExit}
        title={t('settings.discardTitle')}
        description={t('settings.discardDesc')}
        confirmLabel={t('settings.discardAction')}
        onCancel={() => settleExit(false)}
        onConfirm={() => settleExit(true)}
      />
    </div>
  );
}
