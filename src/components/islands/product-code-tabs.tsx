import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Check, Copy } from 'lucide-preact';

import { appI18n, type LangProps } from '../../i18n/app';

export interface CodeTab {
  label: string;
  code: string;
}

interface Props extends Partial<LangProps> {
  tabs: CodeTab[];
  filename?: string;
}

export default function ProductCodeTabs({ tabs, filename, lang = 'en' }: Props) {
  const { t } = appI18n(lang);
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uid = useId();

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    const code = tabs[active]?.code ?? '';

    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const area = document.createElement('textarea');
      area.value = code;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(area);
      }
    }

    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next =
      event.key === 'ArrowRight'
        ? (active + 1) % tabs.length
        : (active - 1 + tabs.length) % tabs.length;
    setActive(next);
    const tab = document.getElementById(`${uid}-tab-${next}`);
    tab?.focus();
  };

  return (
    <div class="pct">
      <div class="pct-bar">
        <div class="pct-tabs" role="tablist" aria-label={filename ?? t('Code examples')} onKeyDown={onKeyDown}>
          {tabs.map((tab, index) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              id={`${uid}-tab-${index}`}
              class={index === active ? 'on' : ''}
              aria-selected={index === active}
              aria-controls={`${uid}-panel`}
              tabIndex={index === active ? 0 : -1}
              onClick={() => setActive(index)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div class="pct-actions">
          {filename && <span class="pct-file">{filename}</span>}
          <button
            type="button"
            class="pct-copy"
            onClick={copy}
            aria-label={copied ? t('Code copied') : t('Copy code to clipboard')}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? t('Copied') : t('Copy')}</span>
          </button>
        </div>
      </div>

      <pre class="pct-pre">
        <code id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${active}`}>
          {tabs[active]?.code}
        </code>
      </pre>
    </div>
  );
}
