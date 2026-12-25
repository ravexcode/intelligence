import { useState } from 'preact/hooks';
import type { LangProps } from '../../../i18n/app';
import { api, type BillingSubscription, type Member, type PlatformLlmUsage, type SandboxAllowance, type WorkspaceBilling } from '../../../lib/api';
import { PLANS, SEAT_TIERS, emptySeats, seatCount, seatsAiUsd, seatsMinutes, seatsPrice, type SeatCounts, type SeatTier } from '../../../data/plans';
import { minutes, sandboxShare } from './coder';
import { LoadStatus, PageHead, WithWorkspace, formatDate, useAction, useLoad, type Ready } from './ui';

/**
 * Billing (backend/src/routes/billing.ts). Cloud computing for the Coder is sold
 * per workspace as seats: one monthly Stripe subscription, one seat per member,
 * all included minutes in one shared pool, hard cap without overage.
 *
 * The server decides everything (402 SANDBOX_*, 403 by role); this view only
 * shows the state and sends the owner to Stripe Checkout or the Customer Portal.
 * Card data never touches this app.
 */

export type BillingState = 'none' | 'active' | 'cancels' | 'past_due' | 'pending' | 'ended';

/** One label for the subscription, from Stripe's status. */
export function billingState(subscription: BillingSubscription | null): BillingState {
  if (!subscription?.status) return 'none';
  if (subscription.status === 'active' || subscription.status === 'trialing') return subscription.cancelAtPeriodEnd ? 'cancels' : 'active';
  if (subscription.status === 'past_due') return 'past_due';
  if (subscription.status === 'incomplete') return 'pending';
  return 'ended';
}

/** Only Stripe-hosted https pages leave the app. */
export function safeStripeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /(^|\.)stripe\.com$/.test(parsed.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** S1: a checkout refused for a pending payment carries the invoice that resumes it. */
export function pendingInvoiceUrl(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const { code, details } = error as { code?: unknown; details?: unknown };
  if (code !== 'BILLING_PAYMENT_PENDING' || !details || typeof details !== 'object') return null;
  const url = (details as { invoiceUrl?: unknown }).invoiceUrl;
  return typeof url === 'string' ? safeStripeUrl(url) : null;
}

/** Free seats per plan (bought − assigned). */
export function freeSeats(seats: SeatCounts, assigned: SeatCounts | null): SeatCounts {
  const free = emptySeats();
  for (const tier of SEAT_TIERS) free[tier] = Math.max(0, seats[tier] - (assigned?.[tier] ?? 0));
  return free;
}

export const STATE_TEXT: Record<BillingState, string> = {
  none: 'Basic · no cloud computing',
  active: 'Active',
  cancels: 'Cancels at the end of the period',
  past_due: 'Payment failed',
  pending: 'Waiting for the first payment',
  ended: 'Ended',
};

const sizeText = (t: Ready['i18n']['t'], tier: SeatTier) =>
  t('{vcpus} vCPU · {memory} GB · {max} at once', { vcpus: PLANS[tier].vcpus, memory: PLANS[tier].memoryGb, max: PLANS[tier].maxConcurrent });

function PoolMeter({ i18n, pool }: { i18n: Ready['i18n']; pool: SandboxAllowance }) {
  const { t, lang } = i18n;
  const share = sandboxShare(pool);
  return (
    <div class="ws-budget">
      <p>
        {t('{used} of {total} pool minutes used this period.', { used: minutes(pool.usedSeconds + pool.reservedSeconds), total: minutes(pool.monthlySeconds) })}
      </p>
      <div class={`ws-meter${pool.remainingSeconds < 120 ? ' full' : share >= 80 ? ' high' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={t('Pool minutes used')}>
        <span style={{ width: `${share}%` }} />
      </div>
      <p class="ap-hint">
        {t('The pool resets on {date}. A minute is sandbox time from creation to deletion, not CPU time. When the pool runs out, new sandboxes don’t start; there are no overage charges.', { date: formatDate(pool.periodEnd, lang) })}
      </p>
    </div>
  );
}

/** Share (0-100) of the AI pool spent or reserved this period. */
export function aiShare(usage: PlatformLlmUsage): number {
  if (usage.poolUsd <= 0) return usage.spentUsd + usage.reservedUsd > 0 ? 100 : 0;
  return Math.min(100, Math.round(((usage.spentUsd + usage.reservedUsd) / usage.poolUsd) * 100));
}

const usd = (value: number, lang: string) =>
  new Intl.NumberFormat(lang === 'es' ? 'es-MX' : 'en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

/** What happens when the included credits run out; `null` on older servers. */
export type FallbackState = 'own-key' | 'stop' | null;
export function fallbackState(usage: PlatformLlmUsage): FallbackState {
  if (!usage.byokFallback) return null;
  return usage.byokFallback.enabled ? 'own-key' : 'stop';
}

/** Included AI credits this period and what happens after them; shown in Billing and Usage. */
export function AiPoolMeter({ i18n, usage }: { i18n: Ready['i18n']; usage: PlatformLlmUsage }) {
  const { t, lang } = i18n;
  const share = aiShare(usage);
  const date = formatDate(usage.periodEnd, lang);
  const after = fallbackState(usage);
  const own = usage.byokFallback;
  return (
    <div class="ws-budget">
      <p>{t('{used} of {total} of included AI credits used this period.', { used: usd(usage.spentUsd + usage.reservedUsd, lang), total: usd(usage.poolUsd, lang) })}</p>
      <div class={`ws-meter${usage.remainingUsd <= 0 ? ' full' : share >= 80 ? ' high' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={t('AI credits used')}>
        <span style={{ width: `${share}%` }} />
      </div>
      <p class="ap-hint">
        {usage.eligible
          ? t('Your model calls use these credits first. They reset on {date}.', { date })
          : t('You don’t have a paid seat, so your runs need a workspace or personal provider key. The credits reset on {date}.', { date })}
      </p>
      {usage.eligible && after && (
        <p class="ap-hint" data-fallback={after}>
          <strong>{t('When they run out:')}</strong>{' '}
          {after === 'own-key'
            ? t('calls continue on a workspace or personal provider key that serves the model. That provider bills you directly, not Intelligence.')
            : t('calls stop until {date}. An owner or admin turned off the fallback to your own keys.', { date })}
        </p>
      )}
      {own && own.ownKeyCalls > 0 && (
        <p class="ap-hint">
          {t('{n} calls ran on your own keys after the credits ran out this period (about {usd}, billed by your provider).', { n: own.ownKeyCalls, usd: usd(own.ownKeyEstimatedUsd, lang) })}
        </p>
      )}
    </div>
  );
}

/** OWNER/ADMIN switch: continue on own keys when the credits run out (default on). */
function FallbackSwitch({ i18n, workspace, usage, reload }: Pick<Ready, 'i18n' | 'workspace'> & { usage: PlatformLlmUsage; reload: () => void }) {
  const { t } = i18n;
  const action = useAction(i18n);
  const enabled = usage.byokFallback?.enabled ?? true;
  const toggle = (next: boolean) =>
    void action.run(async () => {
      await api.setLlmFallback(workspace.id, next);
      reload();
    });
  return (
    <div class="ws-budget">
      <label class="ap-check">
        <input type="checkbox" checked={enabled} disabled={action.busy} onChange={(event) => toggle((event.currentTarget as HTMLInputElement).checked)} />{' '}
        {t('Use our own provider keys when the included AI credits run out')}
      </label>
      <p class="ap-hint">
        {enabled
          ? t('On: calls continue on the workspace’s or the member’s provider key that serves the model, billed by that provider. Off: calls stop until the next period.')
          : t('Off: when the credits run out, model calls stop until the next period, even if a provider key exists.')}
      </p>
      {action.error && <p class="ap-error" role="alert">{action.error}</p>}
    </div>
  );
}

function MySeat({ i18n, me }: { i18n: Ready['i18n']; me: SandboxAllowance }) {
  const { t } = i18n;
  const seat = me.seat;
  if (seat) {
    return (
      <p>
        {seat.source === 'operator'
          ? t('Your seat: {plan} (granted by the Intelligence team) · {size}', { plan: PLANS[seat.tier].name, size: sizeText(t, seat.tier) })
          : t('Your seat: {plan} · {size}', { plan: PLANS[seat.tier].name, size: sizeText(t, seat.tier) })}
      </p>
    );
  }
  const text =
    me.reason === 'PAYMENT_PAST_DUE'
      ? t('The last payment failed. New cloud tasks are paused while Stripe retries; running ones finish.')
      : me.reason === 'NO_SEAT'
        ? t('You don’t have a seat. Ask the owner or an admin to assign one.')
        : t('This workspace has no cloud computing. Workflows, agents, boards and the MCP server still work.');
  return <p class="ap-note" role="status">{text}</p>;
}

function Checkout({ i18n, workspace }: Ready) {
  const { t, lang } = i18n;
  const [seats, setSeats] = useState<SeatCounts>({ ...emptySeats(), PLUS: 1 });
  const action = useAction(i18n);
  const total = seatCount(seats);
  const go = () =>
    void action.run(async () => {
      const { url } = await api.billingCheckout(workspace.id, seats, lang);
      const safe = safeStripeUrl(url);
      if (!safe) throw new Error(t('Stripe returned an unexpected address.'));
      window.location.assign(safe);
    });
  return (
    <section class="ap-section" aria-labelledby="bl-buy">
      <h2 id="bl-buy">{t('Buy seats')}</h2>
      <p class="ap-hint">{t('One seat per member who needs cloud computing. All included minutes go into one pool for the workspace, and each seat adds AI credits, used first, to one pool. Billed monthly in USD by Stripe, taxes included; no team discount.')}</p>
      <div class="ap-table-wrap">
        <table class="ap-table">
          <thead>
            <tr>
              <th scope="col">{t('Plan')}</th>
              <th scope="col">{t('Sandbox')}</th>
              <th scope="col" class="num">{t('Minutes per seat')}</th>
              <th scope="col" class="num">{t('AI credits per seat')}</th>
              <th scope="col" class="num">{t('Price per seat')}</th>
              <th scope="col" class="num">{t('Seats')}</th>
            </tr>
          </thead>
          <tbody>
            {SEAT_TIERS.map((tier) => (
              <tr key={tier}>
                <th scope="row">{PLANS[tier].name}</th>
                <td data-label={t('Sandbox')}>{sizeText(t, tier)}</td>
                <td class="num" data-label={t('Minutes per seat')}>{PLANS[tier].includedMinutes}</td>
                <td class="num" data-label={t('AI credits per seat')}>${PLANS[tier].platformLlmUsdMonthly}</td>
                <td class="num" data-label={t('Price per seat')}>${PLANS[tier].priceUsdMonthly}</td>
                <td class="num" data-label={t('Seats')}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={seats[tier]}
                    aria-label={t('{plan} seats', { plan: PLANS[tier].name })}
                    onInput={(event) => setSeats({ ...seats, [tier]: Math.max(0, Math.min(100, Number((event.currentTarget as HTMLInputElement).value) || 0)) })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{t('{seats} seats · {minutes} pool minutes and ${ai} of AI credits per period · ${price} per month, taxes included', { seats: total, minutes: seatsMinutes(seats), ai: seatsAiUsd(seats), price: seatsPrice(seats) })}</p>
      {action.error && <p class="ap-error" role="alert">{action.error}</p>}
      {pendingInvoiceUrl(action.reason) && (
        <p>
          <a href={pendingInvoiceUrl(action.reason)!} target="_blank" rel="noopener noreferrer">{t('Finish the pending payment')}</a>
        </p>
      )}
      <button type="button" class="btn btn-accent" disabled={action.busy || total === 0} onClick={go}>
        {t('Continue to Stripe')}
      </button>
    </section>
  );
}

function SeatQuantities({ i18n, workspace, billing, reload }: Ready & { billing: WorkspaceBilling; reload: () => void }) {
  const { t } = i18n;
  const [draft, setDraft] = useState<SeatCounts>(billing.seats);
  const [invoice, setInvoice] = useState<string | null>(null);
  const action = useAction(i18n);
  const save = (tier: SeatTier) =>
    void action.run(async () => {
      const result = await api.setSeatQuantity(workspace.id, tier, draft[tier]);
      setInvoice(result.pending ? safeStripeUrl(result.invoiceUrl) : null);
      reload();
    });
  return (
    <section class="ap-section" aria-labelledby="bl-seats">
      <h2 id="bl-seats">{t('Seats')}</h2>
      <p class="ap-hint">{t('Adding a seat is charged now for the rest of the period and adds its minutes to the pool in the same proportion. Removing a seat has no refund and doesn’t reduce this period’s pool; the next invoice uses the new number.')}</p>
      <div class="ap-table-wrap">
        <table class="ap-table">
          <thead>
            <tr>
              <th scope="col">{t('Plan')}</th>
              <th scope="col" class="num">{t('Bought')}</th>
              <th scope="col" class="num">{t('Assigned')}</th>
              {billing.permissions.manageBilling && <th scope="col" class="num">{t('Change')}</th>}
            </tr>
          </thead>
          <tbody>
            {SEAT_TIERS.map((tier) => (
              <tr key={tier}>
                <th scope="row">{PLANS[tier].name} <span class="ap-hint">{sizeText(t, tier)}</span></th>
                <td class="num" data-label={t('Bought')}>{billing.seats[tier]}</td>
                <td class="num" data-label={t('Assigned')}>{billing.assigned?.[tier] ?? '—'}</td>
                {billing.permissions.manageBilling && (
                  <td class="num" data-label={t('Change')}>
                    <input
                      type="number"
                      min={billing.assigned?.[tier] ?? 0}
                      max={100}
                      value={draft[tier]}
                      aria-label={t('{plan} seats', { plan: PLANS[tier].name })}
                      onInput={(event) => setDraft({ ...draft, [tier]: Math.max(0, Math.min(100, Number((event.currentTarget as HTMLInputElement).value) || 0)) })}
                    />{' '}
                    <button type="button" class="btn btn-ghost btn-sm" disabled={action.busy || draft[tier] === billing.seats[tier]} onClick={() => save(tier)}>
                      {t('Save')}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {invoice && (
        <p class="ap-note" role="status">
          {t('Stripe is waiting for the payment. The seats are added once it’s paid.')}{' '}
          <a href={invoice} target="_blank" rel="noopener noreferrer">{t('Pay the invoice')}</a>
        </p>
      )}
      {action.error && <p class="ap-error" role="alert">{action.error}</p>}
    </section>
  );
}

function Assignments({ i18n, workspace, billing, reload }: Ready & { billing: WorkspaceBilling; reload: () => void }) {
  const { t } = i18n;
  const members = useLoad(() => api.members(workspace.id).then(({ data }) => data, () => [] as Member[]), [workspace.id]);
  const action = useAction(i18n);
  const byUser = new Map((billing.assignments ?? []).map((seat) => [seat.userId, seat.tier]));
  const free = freeSeats(billing.seats, billing.assigned);
  const assign = (userId: string, value: string) =>
    void action.run(async () => {
      await api.assignSeat(workspace.id, userId, value ? (value as SeatTier) : null);
      reload();
    });
  return (
    <section class="ap-section" aria-labelledby="bl-assign">
      <h2 id="bl-assign">{t('Who has a seat')}</h2>
      <p class="ap-hint">{t('The sandbox size and how many run at once follow the seat of the member who starts the task. Members without a seat can’t start cloud tasks. Removing a seat stops that member’s running sandbox.')}</p>
      {!members.data ? (
        <LoadStatus i18n={i18n} state={members} />
      ) : (
        <div class="ap-table-wrap">
          <table class="ap-table">
            <thead>
              <tr>
                <th scope="col">{t('Member')}</th>
                <th scope="col">{t('Role')}</th>
                <th scope="col">{t('Seat')}</th>
              </tr>
            </thead>
            <tbody>
              {members.data.map((member) => {
                const current = byUser.get(member.id) ?? '';
                return (
                  <tr key={member.id}>
                    <th scope="row">{member.name || member.email}</th>
                    <td data-label={t('Role')}>{member.role}</td>
                    <td data-label={t('Seat')}>
                      <select
                        value={current}
                        disabled={action.busy || member.role === 'VIEWER'}
                        aria-label={t('Seat of {name}', { name: member.name || member.email })}
                        onChange={(event) => assign(member.id, (event.currentTarget as HTMLSelectElement).value)}
                      >
                        <option value="">{t('No seat')}</option>
                        {SEAT_TIERS.filter((tier) => tier === current || free[tier] > 0).map((tier) => (
                          <option key={tier} value={tier}>
                            {PLANS[tier].name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {action.error && <p class="ap-error" role="alert">{action.error}</p>}
    </section>
  );
}

function Billing(ready: Ready) {
  const { i18n, workspace } = ready;
  const { t, lang } = i18n;
  const state = useLoad(() => api.billing(workspace.id), [workspace.id]);
  const portal = useAction(i18n);
  const checkout = new URLSearchParams(window.location.search).get('checkout');
  const head = <PageHead title={t('Billing')} sub={t('Cloud computing seats for the Coder and the shared pool of sandbox minutes.')} />;
  if (!state.data) {
    return (
      <>
        {head}
        <LoadStatus i18n={i18n} state={state} />
      </>
    );
  }
  const billing = state.data;
  const status = billingState(billing.subscription);
  const reload = () => void state.reload();
  const openPortal = () =>
    void portal.run(async () => {
      const { url } = await api.billingPortal(workspace.id, lang);
      const safe = safeStripeUrl(url);
      if (!safe) throw new Error(t('Stripe returned an unexpected address.'));
      window.location.assign(safe);
    });
  const hasSubscription = status !== 'none' && status !== 'ended';
  return (
    <>
      {head}
      {checkout === 'success' && <p class="ap-note" role="status">{t('Payment sent. Seats appear here as soon as Stripe confirms it, usually within seconds. Reload if they don’t.')}</p>}
      {checkout === 'cancelled' && <p class="ap-note" role="status">{t('Checkout was cancelled. Nothing was charged.')}</p>}
      {!billing.configured && <p class="ap-note" role="status">{t('Billing isn’t set up on this server yet.')}</p>}
      {(billing.duplicateSubscriptions ?? 0) > 0 && (
        <p class="ap-error" role="alert">
          {t('This workspace has a second active Stripe subscription, so it may be charged twice. Only the first one counts. Support cancels and refunds the extra one; contact them if it isn’t gone soon.')}
        </p>
      )}

      <section class="ap-section" aria-labelledby="bl-plan">
        <h2 id="bl-plan">{t('Plan')}</h2>
        <p>
          <strong>{t(STATE_TEXT[status])}</strong>
          {billing.subscription?.currentPeriodEnd && hasSubscription && (
            <> · {status === 'cancels' ? t('Access ends on {date}', { date: formatDate(billing.subscription.currentPeriodEnd, lang) }) : t('Renews on {date}', { date: formatDate(billing.subscription.currentPeriodEnd, lang) })}</>
          )}
        </p>
        {status === 'past_due' && <p class="ap-note" role="status">{t('Stripe couldn’t charge the last invoice and is retrying. New cloud tasks are paused until it’s paid; if every retry fails, cloud computing stops.')}</p>}
        <MySeat i18n={i18n} me={billing.me} />
        {billing.operatorGrant && (
          <p class="ap-hint">{t('The Intelligence team added {minutes} minutes per period and a {plan} seat for members without one.', { minutes: minutes(billing.operatorGrant.monthlySeconds), plan: PLANS[billing.operatorGrant.tier].name })}</p>
        )}
        {billing.permissions.manageBilling && billing.subscription?.hasCustomer && (
          <>
            <button type="button" class="btn btn-ghost" disabled={portal.busy || !billing.configured} onClick={openPortal}>
              {t('Payment method, invoices and cancellation')}
            </button>
            {portal.error && <p class="ap-error" role="alert">{portal.error}</p>}
          </>
        )}
      </section>

      {(hasSubscription || billing.operatorGrant) && (
        <section class="ap-section" aria-labelledby="bl-pool">
          <h2 id="bl-pool">{t('Minute pool')}</h2>
          <PoolMeter i18n={i18n} pool={billing.pool} />
        </section>
      )}

      {billing.platformLlm && (hasSubscription || billing.platformLlm.poolUsd > 0) && (
        <section class="ap-section" aria-labelledby="bl-ai">
          <h2 id="bl-ai">{t('Included AI credits')}</h2>
          <AiPoolMeter i18n={i18n} usage={billing.platformLlm} />
          {billing.permissions.manageLlmFallback && billing.platformLlm.byokFallback && (
            <FallbackSwitch i18n={i18n} workspace={workspace} usage={billing.platformLlm} reload={reload} />
          )}
        </section>
      )}

      {hasSubscription && (billing.permissions.manageBilling || billing.permissions.assignSeats) && (
        <SeatQuantities {...ready} billing={billing} reload={reload} key={JSON.stringify(billing.seats)} />
      )}
      {hasSubscription && billing.permissions.assignSeats && <Assignments {...ready} billing={billing} reload={reload} />}

      {!hasSubscription && billing.configured && (billing.permissions.manageBilling ? <Checkout {...ready} /> : <p class="ap-hint">{t('Only the workspace owner can buy seats.')}</p>)}

      <p class="ap-hint">{t('Members with a paid seat use the included AI credits first, then a workspace or personal provider key if an owner or admin allows it; that provider bills that usage directly, never Intelligence. Members without a paid seat always use a provider key. Prices include taxes.')}</p>
    </>
  );
}

export default function BillingView({ lang }: LangProps) {
  return <WithWorkspace lang={lang}>{(ready) => <Billing {...ready} />}</WithWorkspace>;
}
