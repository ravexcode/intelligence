import { useState } from 'preact/hooks';
import { RotateCcw } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import { decide, waitingDecision, type DecisionDemo } from '../../../lib/landing-demo';
import { DemoTag, useFocusRescue, useHydrated } from './demo-ui';

/** Approve or reject a waiting run and see where it goes. */
export default function LandingDecision({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const root = useFocusRescue<HTMLDivElement>();
  const [state, setState] = useState<DecisionDemo>(waitingDecision);
  const decided = state.status !== 'WAITING_APPROVAL';
  const time = state.decidedAt?.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });

  const branch = (approved: boolean) => {
    const status = approved ? 'QUEUED' : 'FAILED';
    const chosen = state.status === status;
    return (
      <div class={`${chosen ? 'chosen' : ''}${decided && !chosen ? ' faded' : ''}`}>
        <button
          type="button"
          class={approved ? 'btn btn-primary' : 'btn btn-ghost'}
          disabled={!hydrated || decided}
          aria-pressed={chosen}
          onClick={() => setState(decide(state, approved, new Date()))}
        >
          {approved ? t('Approve') : t('Reject')}
        </button>
        <code class={approved ? 'ok' : 'no'}>{status}</code>
        <em>{approved ? t('The run resumes') : t('The run stops')}</em>
      </div>
    );
  };

  return (
    <div class="ld-decision" ref={root}>
      <div class="ld-decision-head">
        <i class={`ld-dot ${decided ? (state.status === 'QUEUED' ? 'done' : 'fail') : 'wait'}`} aria-hidden="true" />
        <code>{state.status}</code>
        <DemoTag t={t} />
      </div>
      <div class="ld-branches">
        {branch(true)}
        {branch(false)}
      </div>
      <p class="ld-hint" role="status">
        {decided && time ? t('Decided by you at {time}. A decision cannot be changed.', { time }) : ''}
      </p>
      {decided && (
        <button type="button" class="btn btn-quiet" data-focus-fallback onClick={() => setState(waitingDecision())}>
          <RotateCcw size={15} aria-hidden="true" />
          {t('Reset the example')}
        </button>
      )}
    </div>
  );
}
