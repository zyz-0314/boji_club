import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Download, Share } from 'lucide-react';
import { isIos, isIosSafari, usePwaInstall } from '@/core/pwa/install';
import { PageHeader } from '@/shared/components/PageHeader';

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="divide-y divide-border-soft">
      {items.map((text, i) => (
        <li key={text} className="flex gap-2.5 py-2.5">
          <span className="num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-medium text-text-2">
            {i + 1}
          </span>
          <span className="text-[12.5px] leading-relaxed text-text">{text}</span>
        </li>
      ))}
    </ol>
  );
}

export function PwaInstallPanel({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const installed = usePwaInstall((s) => s.installed);
  const promptEvent = usePwaInstall((s) => s.promptEvent);
  const install = usePwaInstall((s) => s.install);
  const [dismissed, setDismissed] = useState(false);

  const onInstall = async () => {
    const outcome = await install();
    setDismissed(outcome === 'dismissed');
  };

  const ios = isIos();
  const iosSafari = isIosSafari();

  return (
    <div className="pb-6">
      <PageHeader
        title={t('settings.installTitle')}
        description={t('settings.installDesc')}
        back
        onBack={onBack}
      />

      <div className="panel mb-5 flex items-center gap-3 px-3.5 py-3">
        <img
          src="/icons/apple-touch-icon.png"
          alt=""
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-[2px]"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-text">Boji Club</p>
          <p className="mt-0.5 text-[11.5px] text-text-3">
            {installed ? t('settings.installInstalledDesc') : t('settings.installDesc')}
          </p>
        </div>
        {installed && (
          <span className="tag flex shrink-0 items-center gap-1">
            <Check size={12} strokeWidth={2.2} />
            {t('settings.installInstalled')}
          </span>
        )}
      </div>

      {!installed && promptEvent && (
        <section className="mb-5">
          <button
            type="button"
            onClick={() => void onInstall()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-[2px] bg-[#14161A] text-[13px] font-semibold text-[#F2F1EC] transition-colors hover:bg-[#2C2F35] active:opacity-90"
          >
            <Download size={15} strokeWidth={2} />
            {t('settings.installButton')}
          </button>
          {dismissed && (
            <p className="mt-2 px-1 text-[11px] text-text-3">{t('settings.installDismissed')}</p>
          )}
        </section>
      )}

      {!installed && !promptEvent && ios && iosSafari && (
        <section className="mb-5">
          <h2 className="micro mb-1.5 flex items-center gap-1.5 px-1">
            <Share size={12} strokeWidth={1.8} />
            {t('settings.installIosTitle')}
          </h2>
          <div className="panel px-3.5">
            <Steps
              items={[
                t('settings.installIosStep1'),
                t('settings.installIosStep2'),
                t('settings.installIosStep3'),
                t('settings.installIosStep4'),
              ]}
            />
          </div>
        </section>
      )}

      {!installed && !promptEvent && ios && !iosSafari && (
        <section className="mb-5">
          <div className="panel px-3.5 py-3">
            <p className="text-[12.5px] leading-relaxed text-text">
              {t('settings.installIosOtherBrowser')}
            </p>
          </div>
        </section>
      )}

      {!installed && !promptEvent && !ios && (
        <section className="mb-5">
          <h2 className="micro mb-1.5 px-1">{t('settings.installManualTitle')}</h2>
          <div className="panel px-3.5">
            <Steps
              items={[
                t('settings.installManualStep1'),
                t('settings.installManualStep2'),
                t('settings.installManualStep3'),
              ]}
            />
          </div>
        </section>
      )}

      <p className="px-1 text-[11px] leading-relaxed text-text-3">{t('settings.installDataNote')}</p>
    </div>
  );
}
