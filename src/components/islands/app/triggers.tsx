import { useState } from 'preact/hooks';
import { Copy, KeyRound } from 'lucide-preact';
import type { AppI18n } from '../../../i18n/app';
import type { Locale } from '../../../i18n/core';
import { api, type TriggerSync, type WorkflowTrigger } from '../../../lib/api';
import { ErrorNote, LoadState, formatDate, useAction, useLoad } from './ui';

/**
 * Workflow triggers (Z1, backend/src/workflow/triggers.ts). A schedule or a
 * webhook follows the published version. The webhook secret comes back only
 * when it is created or rotated: it lives in component state until the person
 * dismisses it and is never stored.
 */

/** What the editor says after publishing, from the `trigger` the server returned. */
export function publishedTriggerText(t: AppI18n['t'], lang: Locale, trigger: TriggerSync | undefined): string {
  if (trigger?.kind === 'SCHEDULE') {
    return trigger.nextRunAt ? t('Scheduled. Next run {date}.', { date: formatDate(trigger.nextRunAt, lang) }) : t('Scheduled.');
  }
  if (trigger?.kind === 'WEBHOOK') return t('The webhook is live.');
  return '';
}

function CopyButton({ t, value, label }: { value: string; label: string } & Pick<AppI18n, 't'>) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      aria-label={label}
      onClick={() =>
        void navigator.clipboard?.writeText(value).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }
    >
      <Copy size={14} aria-hidden="true" /> {copied ? t('Copied') : t('Copy')}
    </button>
  );
}

/** The signing secret, once. Closing it drops it from memory. */
export function OneTimeSecret({ i18n, url, secret, onDone }: { i18n: AppI18n; url: string; secret: string; onDone: () => void }) {
  const { t } = i18n;
  return (
    <section class="ap-note tr-secret" aria-labelledby="tr-secret-title" role="region">
      <h3 id="tr-secret-title">
        <KeyRound size={16} aria-hidden="true" /> {t('Save the webhook secret now')}
      </h3>
      <p>{t('This is the only time it is shown. If you lose it, rotate it to get a new one.')}</p>
      <ul class="ap-secrets">
        <li>
          <span>
            <strong>{t('URL')}</strong>
            <code>{url}</code>
          </span>
          <CopyButton t={t} value={url} label={t('Copy the webhook URL')} />
        </li>
        <li>
          <span>
            <strong>{t('Secret')}</strong>
            <code>{secret}</code>
          </span>
          <CopyButton t={t} value={secret} label={t('Copy the webhook secret')} />
        </li>
      </ul>
      <p class="ap-hint">
        {t('Sign each request: header {sig} with the HMAC-SHA256 of {payload}, a unique {id} per delivery and {ts} in Unix seconds, within 5 minutes. Retries with the same delivery id start one run.', {
          sig: 'X-Intelligence-Signature: v2=<hex>',
          payload: 'v2:<timestamp>.<delivery>.<body>',
          id: 'X-Intelligence-Delivery',
          ts: 'X-Intelligence-Timestamp',
        })}
      </p>
      <p class="ap-hint">
        {t('Older senders can still sign {legacy}; then the same signed timestamp and body start one run.', {
          legacy: 'sha256=<hex> (<timestamp>.<body>)',
        })}
      </p>
      <button type="button" class="btn btn-ghost btn-sm" onClick={onDone}>
        {t('I saved it')}
      </button>
    </section>
  );
}

/** Current trigger of the published version, with secret rotation for owners and admins. */
export function TriggerPanel({ i18n, workflowId, canRotate, version }: { i18n: AppI18n; workflowId: string; canRotate: boolean; version: number }) {
  const { t, lang } = i18n;
  const state = useLoad<WorkflowTrigger>(() => api.workflowTrigger(workflowId), [workflowId, version]);
  const rotate = useAction(i18n);
  const [confirming, setConfirming] = useState(false);
  const [fresh, setFresh] = useState<{ url: string; secret: string } | null>(null);
  return (
    <section class="ap-section tr-panel" aria-labelledby="tr-title">
      <h2 id="tr-title">{t('How it starts')}</h2>
      <LoadState i18n={i18n} state={state}>
        {(trigger) => (
          <>
            {trigger.kind === 'MANUAL' && <p class="ap-none">{t('Manual: someone chooses Run.')}</p>}
            {trigger.kind === 'SCHEDULE' && (
              <dl class="ap-facts">
                <div>
                  <dt>{t('Schedule (UTC)')}</dt>
                  <dd>
                    <code>{trigger.cron}</code>
                  </dd>
                </div>
                <div>
                  <dt>{t('Next run')}</dt>
                  <dd>{formatDate(trigger.nextRunAt ?? null, lang)}</dd>
                </div>
                <div>
                  <dt>{t('Last run')}</dt>
                  <dd>{formatDate(trigger.lastRunAt ?? null, lang)}</dd>
                </div>
              </dl>
            )}
            {trigger.kind === 'WEBHOOK' && (
              <>
                <ul class="ap-secrets">
                  <li>
                    <span>
                      <strong>{t('Webhook URL')}</strong>
                      <code>{trigger.url}</code>
                    </span>
                    {trigger.url && <CopyButton t={t} value={trigger.url} label={t('Copy the webhook URL')} />}
                  </li>
                </ul>
                <p class="ap-hint">{t('Last call: {date}', { date: formatDate(trigger.lastRunAt ?? null, lang) })}</p>
                {fresh && <OneTimeSecret i18n={i18n} url={fresh.url} secret={fresh.secret} onDone={() => setFresh(null)} />}
                {canRotate && !fresh && (
                  <div class="ap-actions">
                    {confirming ? (
                      <>
                        <span>{t('The current secret stops working at once. Rotate it?')}</span>
                        <button
                          type="button"
                          class="btn btn-accent btn-sm"
                          disabled={rotate.busy}
                          onClick={() =>
                            void rotate.run(async () => {
                              const rotated = await api.rotateWebhookSecret(workflowId);
                              setConfirming(false);
                              setFresh({ url: rotated.url, secret: rotated.secret });
                            })
                          }
                        >
                          {t('Rotate secret')}
                        </button>
                        <button type="button" class="btn btn-quiet btn-sm" onClick={() => setConfirming(false)}>
                          {t('Cancel')}
                        </button>
                      </>
                    ) : (
                      <button type="button" class="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>
                        {t('Rotate secret')}
                      </button>
                    )}
                  </div>
                )}
                {rotate.error && <ErrorNote i18n={i18n} error={rotate.error} />}
              </>
            )}
          </>
        )}
      </LoadState>
    </section>
  );
}
