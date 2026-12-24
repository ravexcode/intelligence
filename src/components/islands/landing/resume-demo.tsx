import { useState } from 'preact/hooks';
import { Play, RefreshCw } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import {
  RESUME_STEPS,
  restartWorker,
  restartedResume,
  startResume,
  tickResume,
  type ResumeDemo,
} from '../../../lib/landing-demo';
import { DemoTag, useFocusRescue, useHydrated, useReducedMotion, useTicker } from './demo-ui';

/** Run four steps and restart the worker halfway: saved steps are not run again. */
export default function LandingResume({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const [state, setState] = useState<ResumeDemo>(restartedResume);
  const running = state.worker !== 'idle';
  const root = useFocusRescue<HTMLDivElement>();

  useTicker(hydrated && running, reduced ? 1200 : 800, () => setState(tickResume));

  const label = (index: number) => {
    if (index < state.saved) return t('Saved');
    if (index === state.saved && state.active) return t('Running');
    if (index === state.saved && state.cut === index) return state.worker === 'down' ? t('Waiting for a worker') : t('Resumes here');
    return t('Pending');
  };
  const tone = (index: number) =>
    index < state.saved ? 'done' : index === state.saved && (state.active || state.cut === index) ? 'wait' : '';

  const steps = Array.from({ length: RESUME_STEPS }, (_, index) => index);
  const status =
    state.worker === 'down'
      ? t('Worker restarted. Saved steps: {n}. The step in progress runs again.', { n: state.saved })
      : !running && state.saved === RESUME_STEPS
        ? state.starts.some((count) => count > 1)
          ? t('All steps finished. Only the step cut off by the restart ran again.')
          : t('All steps finished. Each step ran once.')
        : '';

  return (
    <div class="ld-resume" ref={root}>
      <div class="ld-row-head">
        <DemoTag t={t} />
      </div>
      <ul aria-label={t('Steps of the example run')}>
        {steps.flatMap((index) => [
          ...(state.cut === index
            ? [
                <li key={`cut-${index}`} class="cut">
                  <span>{t('Worker restarts')}</span>
                </li>,
              ]
            : []),
          <li key={index} class={tone(index)}>
            <i class="ld-dot" aria-hidden="true" />
            {t('Step {n}', { n: index + 1 })}
            {(state.starts[index] ?? 0) > 1 && <small>{t('Started {count} times', { count: state.starts[index]! })}</small>}
            <em>{label(index)}</em>
          </li>,
        ])}
      </ul>
      <p class="ld-hint" role="status">
        {status}
      </p>
      <div class="ld-actions">
        <button type="button" class="btn btn-ghost" disabled={!hydrated || running} onClick={() => setState(startResume())}>
          <Play size={15} aria-hidden="true" />
          {t('Start run')}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated || state.worker !== 'up'}
          onClick={() => setState(restartWorker)}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {t('Restart the worker')}
        </button>
      </div>
    </div>
  );
}
