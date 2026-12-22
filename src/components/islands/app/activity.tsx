import { TrendingDown, TrendingUp } from 'lucide-preact';
import { dayStart, smoothPath, weekActivity } from '../../../lib/activity';
import { api, type RunSummary } from '../../../lib/api';
import { LoadState, useLoad, type Ready } from './ui';

const PAGE = 100;
const MAX_PAGES = 5;
const WIDTH = 700;
const HEIGHT = 220;
const DAY = WIDTH / 7;

/** Reads runs, newest first, until they cover this week and the one before. */
async function recentRuns(workspaceId: string) {
  const since = dayStart(new Date(), 13).getTime();
  const runs: RunSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await api.runs(workspaceId, { limit: PAGE, ...(cursor ? { cursor } : {}) });
    runs.push(...result.data);
    cursor = result.nextCursor ?? undefined;
    const last = result.data.at(-1);
    if (!cursor || !last || Date.parse(last.createdAt) < since) return { runs, complete: true };
  }
  return { runs, complete: false };
}

export function WeekChart({ i18n, workspace }: Pick<Ready, 'i18n' | 'workspace'>) {
  const state = useLoad(() => recentRuns(workspace.id), [workspace.id], 60_000);
  return (
    <section class="ap-week" aria-labelledby="week-title" aria-busy={state.data === undefined && state.error === undefined}>
      <h2 id="week-title" class="ap-kicker">{i18n.t('This week')}</h2>
      <LoadState i18n={i18n} state={state}>
        {(data) => <Week i18n={i18n} {...data} />}
      </LoadState>
    </section>
  );
}

function Week({ i18n, runs, complete }: { i18n: Ready['i18n']; runs: RunSummary[]; complete: boolean }) {
  const { t, lang } = i18n;
  const { days, total, previous } = weekActivity(runs);
  // Comparing two empty weeks says nothing.
  if (complete && total === 0 && previous === 0) {
    return <p class="ap-week-change ap-week-head">{t('No runs this week')}</p>;
  }
  const change = total - previous;
  const signed = change > 0 ? `+${change}` : `−${Math.abs(change)}`;
  const top = Math.max(1, ...days.map((day) => day.count));
  const height = (count: number) => HEIGHT - 6 - (count / top) * (HEIGHT - 26);
  const ys = days.map((day) => height(day.count));
  // Half a day of flat line on each side fills the edges, where the chart fades out.
  const line = `M0 ${ys[0]}L${smoothPath(ys, DAY, DAY / 2).slice(1)}L${WIDTH} ${ys[6]}`;
  const weekday = new Intl.DateTimeFormat(lang, { weekday: 'short' });
  const runsText = (count: number) => (count === 1 ? t('1 run') : t('{count} runs', { count }));

  return (
    <>
      <div class="ap-week-head">
        {complete ? (
          <>
            <p class="ap-week-change">
              {change === 0 ? t('Same as last week') : t('{change} vs. last week', { change: signed })}
              {change > 0 && <TrendingUp size={20} class="up" aria-hidden="true" />}
              {change < 0 && <TrendingDown size={20} aria-hidden="true" />}
            </p>
            <p class="ap-hint">{total === 1 ? t('1 run this week') : t('{count} runs this week', { count: total })}</p>
          </>
        ) : (
          <p class="ap-week-change">{t('More than {count} runs recently', { count: runs.length })}</p>
        )}
      </div>
      {complete && (
        <div class="ap-chart">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="week-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="var(--chart-fill)" />
                <stop offset="1" stop-color="var(--chart-fill)" stop-opacity="0.25" />
              </linearGradient>
            </defs>
            <path d={`${line}V${HEIGHT}H0Z`} fill="url(#week-fill)" />
            {[0.14, 0.41, 0.68, 0.95].map((y) => (
              <path key={y} class="grid" d={`M0 ${y * HEIGHT}H${WIDTH}`} />
            ))}
            <path class="line" d={line} />
          </svg>
          <ol>
            {days.map((day, index) => (
              <li key={day.date.getTime()}>
                <span class="ap-chart-hit" aria-hidden="true">
                  <i style={{ top: `${((ys[index] as number) / HEIGHT) * 100}%` }} />
                </span>
                <span>{weekday.format(day.date)}</span>
                <strong aria-hidden="true">{day.count}</strong>
                <span class="sr-only">{runsText(day.count)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
