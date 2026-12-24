import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Play, Unplug, PlugZap } from 'lucide-preact';

import { appI18n, type LangProps } from '../../../i18n/app';
import { approvedRunEvents, disconnect, reconnect, streamAt, tickStream, type StreamDemo } from '../../../lib/landing-demo';
import { DemoNote, DemoTag, useFocusRescue, useHydrated, useReducedMotion, useTicker } from './demo-ui';

/** Event stream of the example run: drop the connection, reconnect, see the missed events replayed. */
export default function LandingStream({ lang = 'en' }: Partial<LangProps>) {
  const { t } = appI18n(lang);
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const events = useMemo(approvedRunEvents, []);
  const total = events.length;
  const [stream, setStream] = useState<StreamDemo>(() => streamAt(total));
  const list = useRef<HTMLOListElement>(null);
  const live = stream.produced < total;
  const root = useFocusRescue<HTMLDivElement>();

  // Slower than the hero so a visitor has time to disconnect halfway.
  useTicker(hydrated && live, reduced ? 1400 : 900, () => setStream((old) => tickStream(old, total)));

  // Keep the newest received event in view without moving the page.
  useLayoutEffect(() => {
    const element = list.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [stream.delivered]);

  const replayed = new Set(stream.replayed);
  const state = !stream.connected
    ? t('Disconnected. The run keeps going.')
    : stream.lastEventId !== null && stream.replayed.length > 0
      ? t('Reconnected with Last-Event-ID: {id}. Replayed {count} missed events.', {
          id: stream.lastEventId,
          count: stream.replayed.length,
        })
      : live
        ? t('Live')
        : t('Run finished. {count} events.', { count: total });

  return (
    <div class="ld-stream" ref={root}>
      <div class="ld-stream-head">
        <code>GET /runs/:id/events</code>
        <DemoTag t={t} />
      </div>
      <ol ref={list} aria-label={t('Events received')}>
        {events.slice(0, stream.delivered).map((type, index) => {
          const seq = index + 1;
          return (
            <li key={seq} class={`${type === 'run.waiting_approval' ? 'wait' : ''}${replayed.has(seq) ? ' replay' : ''}`}>
              <span>{seq}</span>
              <code>{type}</code>
              {replayed.has(seq) && <em>{t('Replayed')}</em>}
            </li>
          );
        })}
        {!stream.connected && stream.produced > stream.delivered && (
          <li class="gap">{t('{count} events waiting on the server', { count: stream.produced - stream.delivered })}</li>
        )}
      </ol>
      <p class="ld-stream-state" role="status">
        {state}
      </p>
      <div class="ld-actions">
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated}
          onClick={() => setStream(streamAt(0))}
        >
          <Play size={15} aria-hidden="true" />
          {t('Replay the run')}
        </button>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={!hydrated || (stream.connected && !live)}
          onClick={() => setStream(stream.connected ? disconnect : reconnect)}
        >
          {stream.connected ? <Unplug size={15} aria-hidden="true" /> : <PlugZap size={15} aria-hidden="true" />}
          {stream.connected ? t('Disconnect') : t('Reconnect')}
        </button>
      </div>
      <DemoNote t={t} />
    </div>
  );
}
