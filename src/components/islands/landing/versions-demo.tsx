import { useState } from 'preact/hooks';
import { Pencil, Play, Upload } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import { editDraft, publish, startVersionRun, startVersions, type VersionsDemo } from '../../../lib/landing-demo';
import { DemoTag, useHydrated } from './demo-ui';

/** Edit the draft, publish it, start runs: published versions and started runs never change. */
export default function LandingVersions({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const [state, setState] = useState<VersionsDemo>(startVersions);
  const [note, setNote] = useState('');
  // The newest three versions; older ones stay as they are, off screen.
  const shown = Array.from({ length: Math.min(3, state.latest) }, (_, index) => state.latest - index);

  return (
    <div class="ld-versions">
      <div class="ld-row-head">
        <DemoTag t={t} />
        <code>POST /publish</code>
      </div>
      <ul aria-label={t('Versions')}>
        <li class={`draft${state.edited ? ' edited' : ''}`}>
          <span>{t('Draft')}</span>
          <em>{state.edited ? t('Edited') : t('Same as version {n}', { n: state.latest })}</em>
        </li>
        {shown.map((n) => (
          <li key={n} class={n === state.latest ? 'latest' : ''}>
            <span>{t('Version {n}', { n })}</span>
            <em>{n === state.latest ? t('New runs use this') : t('Unchanged')}</em>
          </li>
        ))}
      </ul>
      {state.runs.length > 0 && (
        <ul class="ld-version-runs" aria-label={t('Runs')}>
          {state.runs.map((run) => (
            <li key={run.id}>
              <span>{t('Run {id}', { id: run.id })}</span>
              <em>{t('Uses version {n}', { n: run.version })}</em>
            </li>
          ))}
        </ul>
      )}
      <p class="ld-hint" role="status">
        {note}
      </p>
      <div class="ld-actions">
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated}
          onClick={() => {
            setState(editDraft);
            setNote(t('Draft edited. Published versions did not change.'));
          }}
        >
          <Pencil size={15} aria-hidden="true" />
          {t('Edit draft')}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated}
          onClick={() => {
            setState(publish(state));
            setNote(t('Published version {n}.', { n: state.latest + 1 }));
          }}
        >
          <Upload size={15} aria-hidden="true" />
          {t('Publish')}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated}
          onClick={() => {
            setState(startVersionRun(state));
            setNote(t('Run started on version {n}.', { n: state.latest }));
          }}
        >
          <Play size={15} aria-hidden="true" />
          {t('Start run')}
        </button>
      </div>
    </div>
  );
}
