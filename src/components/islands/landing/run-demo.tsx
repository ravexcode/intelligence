import { useState } from 'preact/hooks';
import { ChevronRight, RotateCcw } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import {
  RUN_TEXT,
  STEP_TEXT,
  TRIAGE,
  approveRun,
  isActive,
  pausedRun,
  rejectRun,
  settleRun,
  startRun,
  tickRun,
  type RunDemo,
  type StepStatus,
} from '../../../lib/landing-demo';
import { DemoNote, DemoTag, useFocusRescue, useHydrated, useReducedMotion, useTicker } from './demo-ui';

const TONE: Record<StepStatus, string> = {
  PENDING: 'idle',
  RUNNING: 'run',
  SUCCEEDED: 'done',
  FAILED: 'fail',
  SKIPPED: 'skip',
};

/** Hero window: run the triage workflow, choose the branch, approve or reject the reply. */
export default function LandingRun({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const [run, setRun] = useState<RunDemo>(pausedRun);
  const [isBug, setIsBug] = useState(true);
  const root = useFocusRescue<HTMLDivElement>();

  useTicker(hydrated && isActive(run), 650, () => setRun(tickRun));
  // Reduced motion: no ticking, the run jumps to its next pause.
  const apply = (next: RunDemo) => setRun(reduced ? settleRun(next) : next);

  const decide = (approved: boolean) => apply(approved ? approveRun(run) : rejectRun(run));

  const waiting = run.status === 'WAITING_APPROVAL';
  const busy = isActive(run);
  const stateText = (id: string) =>
    waiting && run.cursor === id ? t('Waiting') : t(STEP_TEXT[run.steps[id] ?? 'PENDING']);

  return (
    <div class="ld-run" ref={root}>
      <div class="ld-bar">
        <span class="ld-crumb">{t('Runs')}</span>
        <ChevronRight size={13} aria-hidden="true" />
        <span>{t('Issue triage')}</span>
        <DemoTag t={t} />
        <span class={`ld-status ${run.status.toLowerCase()}`} role="status">
          {t(RUN_TEXT[run.status])}
        </span>
      </div>

      <div class="ld-body">
        <ol class="ld-steps" aria-label={t('Steps of the example run')}>
          {TRIAGE.map((node) => {
            const status = run.steps[node.id] ?? 'PENDING';
            const tone = waiting && run.cursor === node.id ? 'wait' : TONE[status];
            return (
              <li key={node.id} class={tone} data-step={node.id} data-status={status}>
                <i class="ld-dot" aria-hidden="true" />
                <span class="ld-step-label">{t(node.label)}</span>
                <code>{node.type}</code>
                <span class="ld-step-state">{stateText(node.id)}</span>
              </li>
            );
          })}
        </ol>

        <div class="ld-side">
          <div class="ld-card" tabIndex={-1} data-focus-fallback>
            {waiting ? (
              <>
                <strong>{t('Approve the reply')}</strong>
                <p>{t('The agent drafted a reply to this issue. Nothing is posted until someone approves it.')}</p>
                <div class="ld-actions">
                  <button type="button" class="btn btn-primary" disabled={!hydrated} onClick={() => decide(true)}>
                    {t('Approve')}
                  </button>
                  <button type="button" class="btn btn-ghost" disabled={!hydrated} onClick={() => decide(false)}>
                    {t('Reject')}
                  </button>
                </div>
              </>
            ) : busy ? (
              <>
                <strong>{t('Running the example')}</strong>
                <p>{t('The worker runs one step at a time and saves each result.')}</p>
              </>
            ) : run.status === 'SUCCEEDED' ? (
              <>
                <strong>{t('Run succeeded')}</strong>
                <p>
                  {run.isBug
                    ? t('The reply was approved, then posted.')
                    : t('Not a bug: the approval and the reply were skipped.')}
                </p>
              </>
            ) : (
              <>
                <strong>{t('Run failed')}</strong>
                <p>{t('The reply was rejected, so nothing was posted.')}</p>
              </>
            )}
          </div>

          <fieldset class="ld-choice" disabled={!hydrated || busy}>
            <legend>{t('The agent decides: is it a bug?')}</legend>
            {[true, false].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name={`ld-bug-${lang}`}
                  checked={isBug === value}
                  onChange={() => setIsBug(value)}
                />
                <span>{value ? t('Yes') : t('No')}</span>
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            class="btn btn-ghost"
            disabled={!hydrated || busy}
            onClick={() => apply(startRun(isBug))}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {t('Run the example')}
          </button>
          <DemoNote t={t} />
        </div>
      </div>
    </div>
  );
}
