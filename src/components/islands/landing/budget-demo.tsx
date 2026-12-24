import { useState } from 'preact/hooks';
import { RotateCcw } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import { BUDGETS, ESTIMATES, callModel, startBudget, usd, type BudgetDemo } from '../../../lib/landing-demo';
import { DemoTag, useFocusRescue, useHydrated } from './demo-ui';

/** Pick a run budget and make model calls: a call whose estimate does not fit is never made. */
export default function LandingBudget({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const root = useFocusRescue<HTMLDivElement>();
  const [state, setState] = useState<BudgetDemo>(() => startBudget());
  const [note, setNote] = useState('');
  const percent = Math.min(100, Math.round((state.spent / state.budget) * 100));

  const call = (cents: number) => {
    const next = callModel(state, cents);
    setState(next);
    setNote(
      next.blocked
        ? t('Estimated {cost} does not fit. The call was not made and the run failed.', { cost: usd(cents) })
        : t('Call made for {cost}.', { cost: usd(cents) }),
    );
  };

  return (
    <div class="ld-budget" ref={root}>
      <div class="ld-row-head">
        <DemoTag t={t} />
      </div>
      <fieldset class="ld-choice" disabled={!hydrated}>
        <legend>{t('Run budget')}</legend>
        {BUDGETS.map((cents) => (
          <label key={cents}>
            <input
              type="radio"
              name={`ld-budget-${lang}`}
              checked={state.budget === cents}
              onChange={() => {
                setState(startBudget(cents));
                setNote(t('New run with a budget of {budget}.', { budget: usd(cents) }));
              }}
            />
            <span>{usd(cents)}</span>
          </label>
        ))}
      </fieldset>
      <div class="ld-budget-row">
        <span>{t('Spent')}</span>
        <code>
          {usd(state.spent)} / {usd(state.budget)}
        </code>
      </div>
      <div
        class={`ld-budget-track${state.blocked ? ' blocked' : ''}`}
        role="meter"
        aria-label={t('Run budget used')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${usd(state.spent)} / ${usd(state.budget)}`}
      >
        <i style={{ inlineSize: `${percent}%` }} />
      </div>
      <div class="ld-budget-row">
        <span>{state.blocked ? t('Run failed') : t('Model calls: {count}', { count: state.calls })}</span>
        {state.blocked && <code class="no">BUDGET_EXCEEDED</code>}
      </div>
      <p class="ld-hint" role="status">
        {note}
      </p>
      <div class="ld-actions">
        {ESTIMATES.map((estimate) => (
          <button
            key={estimate.cents}
            type="button"
            class="btn btn-ghost"
            disabled={!hydrated || state.blocked}
            onClick={() => call(estimate.cents)}
          >
            {t(estimate.label)} · {usd(estimate.cents)}
          </button>
        ))}
        {state.blocked && (
          <button
            type="button"
            class="btn btn-icon"
            data-focus-fallback
            aria-label={t('Reset the example')}
            title={t('Reset the example')}
            onClick={() => {
              setState(startBudget(state.budget));
              setNote('');
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
