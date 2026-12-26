import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import type { ActivityKind, SportType } from '@/core/models';
import {
  addRecordTag,
  deleteRecordTag,
  listRecordTags,
  renameRecordTag,
  type RecordTagSummary,
} from '@/core/dev/recordTags';
import { PageHeader } from '@/shared/components/PageHeader';
import { EmptyState } from '@/shared/components/EmptyState';
import { Sheet } from '@/shared/components/Sheet';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { Field, TextInput } from '@/shared/components/Field';
import { Select } from '@/shared/components/Select';
import { SegmentedControl } from '@/shared/components/SegmentedControl';

const SPORT_OPTIONS: SportType[] = [
  'running',
  'football',
  'referee',
  'strength',
  'cycling',
  'hiking',
];

type EditorState = { mode: 'add' } | { mode: 'edit'; name: string } | null;

export function TagManagePage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const [tick, setTick] = useState(0);
  const [editor, setEditor] = useState<EditorState>(null);
  const [draftName, setDraftName] = useState('');
  const [draftKind, setDraftKind] = useState<ActivityKind | ''>('');
  const [draftSport, setDraftSport] = useState<SportType | ''>('');
  const [pending, setPending] = useState<string | null>(null);

  const tags = useMemo(() => listRecordTags(), [tick]);

  const refresh = () => setTick((value) => value + 1);

  const openAdd = () => {
    setDraftName('');
    setDraftKind('');
    setDraftSport('');
    setEditor({ mode: 'add' });
  };

  const openEdit = (tag: RecordTagSummary) => {
    setDraftName(tag.name);
    setDraftKind(tag.kind ?? '');
    setDraftSport(tag.sport ?? '');
    setEditor({ mode: 'edit', name: tag.name });
  };

  const closeEditor = () => setEditor(null);

  const save = () => {
    if (!editor) return;
    const name = draftName.trim();
    if (!name) return;
    const scope = {
      kind: draftKind || undefined,
      sport: draftSport || undefined,
    };
    if (editor.mode === 'edit') {
      renameRecordTag(editor.name, name);
      addRecordTag(name, scope);
    } else {
      addRecordTag(name, scope);
    }
    setEditor(null);
    refresh();
  };

  const remove = (name: string) => {
    deleteRecordTag(name);
    refresh();
  };

  const scopeText = (tag: RecordTagSummary) =>
    [
      tag.kind ? t(`record.${tag.kind}`) : '',
      tag.sport ? t(`sports.${tag.sport}`) : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const tagDescription = (tag: RecordTagSummary) => {
    const usage =
      tag.count > 0
        ? `${t('settings.tagUsage', { count: tag.count })}${
            tag.sports.length > 0
              ? ` · ${tag.sports.map((sport) => t(`sports.${sport}`)).join(' / ')}`
              : ''
          }`
        : t('settings.tagUnused');
    if (!tag.manual) return usage;
    return `${scopeText(tag) || t('settings.tagGeneral')} · ${usage}`;
  };

  const addButton = (
    <button type="button" className="btn-secondary" onClick={openAdd}>
      <Plus size={13} strokeWidth={2} />
      {t('settings.addTag')}
    </button>
  );

  return (
    <div className="pb-6">
      <PageHeader
        title={t('settings.tagManagement')}
        description={t('settings.tagManagementDesc')}
        back
        onBack={onBack}
        actions={addButton}
      />

      {tags.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Tag}
            title={t('settings.tagEmptyTitle')}
            description={t('settings.tagEmptyDesc')}
            action={addButton}
            compact
          />
        </div>
      ) : (
        <>
          <p className="mb-2 px-1 text-[11px] text-text-3">{t('settings.tagHint')}</p>
          <div className="panel divide-y divide-border-soft px-3.5">
            {tags.map((tag) => (
              <div key={tag.name} className="flex min-h-[48px] items-center gap-2 py-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-surface-2 text-text-2">
                  <Tag size={13} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium text-text">
                    {tag.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-text-3">
                    {tagDescription(tag)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={t('common.edit')}
                  title={t('common.edit')}
                  onClick={() => openEdit(tag)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <Pencil size={12} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  aria-label={t('settings.deleteTag')}
                  title={t('settings.deleteTag')}
                  onClick={() => setPending(tag.name)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-danger"
                >
                  <Trash2 size={13} strokeWidth={1.8} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <Sheet
        open={editor !== null}
        onClose={closeEditor}
        title={editor?.mode === 'edit' ? t('settings.editTag') : t('settings.addTag')}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={closeEditor}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!draftName.trim()}
              onClick={save}
            >
              {t('common.save')}
            </button>
          </div>
        }
      >
        <div className="grid gap-3">
          <Field label={t('settings.tagName')}>
            <TextInput
              value={draftName}
              autoFocus
              placeholder={t('settings.tagNamePlaceholder')}
              onChange={(event) => setDraftName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) save();
              }}
            />
          </Field>
          <Field label={t('settings.tagScope')}>
            <SegmentedControl<ActivityKind | ''>
              ariaLabel={t('settings.tagScope')}
              value={draftKind}
              onChange={setDraftKind}
              options={[
                { value: '', label: t('settings.tagScopeAny') },
                { value: 'training', label: t('record.training') },
                { value: 'race', label: t('record.race') },
              ]}
            />
          </Field>
          <Field label={t('settings.tagSport')} hint={t('settings.tagScopeHint')}>
            <Select
              value={draftSport}
              onChange={(value) => setDraftSport(value as SportType | '')}
              ariaLabel={t('settings.tagSport')}
              options={[
                { value: '', label: t('settings.tagSportAny') },
                ...SPORT_OPTIONS.map((sport) => ({
                  value: sport,
                  label: t(`sports.${sport}`),
                })),
              ]}
            />
          </Field>
        </div>
      </Sheet>

      <ConfirmDialog
        open={pending !== null}
        title={t('settings.tagDeleteTitle')}
        description={t('settings.tagDeleteDesc', { name: pending ?? '' })}
        confirmLabel={t('common.delete')}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) remove(pending);
          setPending(null);
        }}
      />
    </div>
  );
}
