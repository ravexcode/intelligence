import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANS, SEAT_TIERS, planList, seatCount, seatsAiUsd, seatsMinutes, seatsPrice } from '../src/data/plans';
import { pricingFaqs } from '../src/data/pricing';
import { aiShare, billingState, fallbackState, freeSeats, pendingInvoiceUrl, safeStripeUrl } from '../src/components/islands/app/billing';
import { sandboxLock } from '../src/components/islands/app/coder';
import { ERROR_TEXT, errorMessage, errorTextMessage, type CoderStatus, type PlatformLlmUsage, type SandboxAllowance } from '../src/lib/api';

describe('plans: the only plan config of the frontend', () => {
  it('matches the owner table (and backend/src/billing/plans.ts)', () => {
    expect(planList.map((p) => [p.name, p.priceUsdMonthly, p.includedMinutes, `${p.vcpus}/${p.memoryGb}`, p.maxConcurrent])).toEqual([
      ['Basic', 0, 0, '0/0', 0],
      ['Plus', 19, 300, '1/2', 1],
      ['Pro', 39, 900, '2/4', 2],
      ['Ultra', 79, 1800, '4/8', 3],
      ['Max', 159, 4000, '4/8', 5],
    ]);
    expect(SEAT_TIERS).toEqual(['PLUS', 'PRO', 'ULTRA', 'MAX']);
  });

  it('prices seats without a team discount and pools their minutes', () => {
    const team = { PRO: 1, PLUS: 2 };
    expect(seatsPrice(team)).toBe(39 + 2 * 19);
    expect(seatsMinutes(team)).toBe(900 + 2 * 300);
    expect(seatCount(team)).toBe(3);
    expect(seatsPrice({ MAX: 3 })).toBe(3 * PLANS.MAX.priceUsdMonthly);
  });

  it('the public copy makes no claim the backend does not enforce', () => {
    const copy = pricingFaqs.flatMap((item) => [item.q, item.a]).join(' ').toLowerCase();
    // "credits" is allowed now: the backend enforces included AI credits per seat (src/billing/platformLlm.ts).
    for (const banned of ['unlimited', 'sso', 'saml', 'dedicated', '14 days', 'priority support', 'runs per month', '/ yr', 'save 20%']) {
      expect({ banned, found: copy.includes(banned) }).toEqual({ banned, found: false });
    }
  });
});

describe('billing view helpers', () => {
  const sub = (status: string | null, cancelAtPeriodEnd = false) => ({
    status,
    cancelAtPeriodEnd,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    poolSeconds: 0,
    hasCustomer: true,
  });

  it('maps Stripe statuses to one label', () => {
    expect(billingState(null)).toBe('none');
    expect(billingState(sub('active'))).toBe('active');
    expect(billingState(sub('trialing'))).toBe('active');
    expect(billingState(sub('active', true))).toBe('cancels');
    expect(billingState(sub('past_due'))).toBe('past_due');
    expect(billingState(sub('incomplete'))).toBe('pending');
    for (const status of ['canceled', 'unpaid', 'incomplete_expired', 'paused']) expect(billingState(sub(status))).toBe('ended');
  });

  it('only leaves the app for Stripe-hosted https pages', () => {
    expect(safeStripeUrl('https://checkout.stripe.com/c/pay/cs_test_1')).toBe('https://checkout.stripe.com/c/pay/cs_test_1');
    expect(safeStripeUrl('https://billing.stripe.com/p/session/x')).toBe('https://billing.stripe.com/p/session/x');
    expect(safeStripeUrl('https://invoice.stripe.com/i/acct/x')).toBe('https://invoice.stripe.com/i/acct/x');
    expect(safeStripeUrl('https://stripe.com.evil.example/x')).toBeNull();
    expect(safeStripeUrl('http://checkout.stripe.com/x')).toBeNull();
    expect(safeStripeUrl('javascript:alert(1)')).toBeNull();
    expect(safeStripeUrl(null)).toBeNull();
  });

  it('counts free seats per plan and never goes negative', () => {
    expect(freeSeats({ PLUS: 2, PRO: 1, ULTRA: 0, MAX: 0 }, { PLUS: 1, PRO: 1, ULTRA: 0, MAX: 0 })).toEqual({ PLUS: 1, PRO: 0, ULTRA: 0, MAX: 0 });
    expect(freeSeats({ PLUS: 1, PRO: 0, ULTRA: 0, MAX: 0 }, { PLUS: 3, PRO: 0, ULTRA: 0, MAX: 0 })).toEqual({ PLUS: 0, PRO: 0, ULTRA: 0, MAX: 0 });
    expect(freeSeats({ PLUS: 1, PRO: 0, ULTRA: 0, MAX: 0 }, null)).toEqual({ PLUS: 1, PRO: 0, ULTRA: 0, MAX: 0 });
  });
});

describe('Coder lock follows the seat', () => {
  const allowance = (overrides: Partial<SandboxAllowance> = {}): SandboxAllowance => ({
    enabled: true,
    monthlySeconds: 18_000,
    usedSeconds: 0,
    reservedSeconds: 0,
    remainingSeconds: 18_000,
    maxConcurrent: 1,
    activeTasks: 0,
    activeCpuMs: 0,
    memoryMbSeconds: 0,
    periodStart: '2026-12-10T00:00:00.000Z',
    periodEnd: '2027-01-10T00:00:00.000Z',
    seat: { source: 'paid', tier: 'PLUS', vcpus: 1, memoryGb: 2, maxConcurrent: 1 },
    ...overrides,
  });
  const status = (sandbox: SandboxAllowance): CoderStatus => ({ configured: true, provider: 'vercel', networkIsolation: true, sandbox, upgradeUrl: null });

  it('a member without a seat or with a failed payment is locked; the server codes are translated', () => {
    expect(sandboxLock(status(allowance()))).toBeNull();
    expect(sandboxLock(status(allowance({ enabled: false, seat: null, reason: 'NO_SEAT' })))).toBe('locked');
    expect(sandboxLock(status(allowance({ enabled: false, seat: null, reason: 'PAYMENT_PAST_DUE', monthlySeconds: 0 })))).toBe('locked');
    for (const code of ['SANDBOX_SEAT_REQUIRED', 'BILLING_NO_FREE_SEAT', 'BILLING_SEATS_ASSIGNED', 'BILLING_NOT_CONFIGURED']) {
      expect(errorMessage({ status: 402, code, message: 'x' })).toBe(ERROR_TEXT[code]);
    }
  });
});

describe('model calls on Intelligence keys and taxes', () => {
  it('each paid seat adds its included AI credits to one pool (backend plans.ts: 6/12/24/48, ~30% of the price)', () => {
    expect(planList.map((p) => p.platformLlmUsdMonthly)).toEqual([0, 6, 12, 24, 48]);
    expect(seatsAiUsd({ PRO: 1, PLUS: 2 })).toBe(12 + 2 * 6);
    for (const tier of SEAT_TIERS) expect(PLANS[tier].platformLlmUsdMonthly / PLANS[tier].priceUsdMonthly).toBeCloseTo(0.3, 1);
  });

  it('the FAQ quotes the same credits, what happens when they run out, and says taxes are included', () => {
    const answer = pricingFaqs.find((item) => item.q === 'Are AI credits included?')?.a ?? '';
    for (const tier of SEAT_TIERS) expect(answer).toContain(`${PLANS[tier].name} $${PLANS[tier].platformLlmUsdMonthly}`);
    expect(answer).toMatch(/provider bills you directly, not Intelligence/);
    expect(answer).toMatch(/owner or admin can turn that fallback off/);
    expect(pricingFaqs.find((item) => item.q === 'Are taxes included?')?.a).toMatch(/^Yes\. Listed prices include taxes\./);
    expect(pricingFaqs.map((item) => item.a).join(' ')).not.toMatch(/taxes are not included|exclude taxes/i);
  });

  it('AI pool share counts reservations and never passes 100', () => {
    const usage = (spentUsd: number, reservedUsd: number, poolUsd: number): PlatformLlmUsage => ({
      eligible: true,
      source: 'paid',
      reason: null,
      poolUsd,
      paidPoolUsd: poolUsd,
      operatorUsd: 0,
      spentUsd,
      reservedUsd,
      remainingUsd: Math.max(0, poolUsd - spentUsd - reservedUsd),
      periodStart: '2026-12-10T00:00:00.000Z',
      periodEnd: '2027-01-10T00:00:00.000Z',
    });
    expect(aiShare(usage(1, 1, 4))).toBe(50);
    expect(aiShare(usage(5, 0, 4))).toBe(100);
    expect(aiShare(usage(0, 0, 0))).toBe(0);
  });

  it('shows what happens when the credits run out: own key (billed by the provider) or a hard stop', () => {
    const base: PlatformLlmUsage = {
      eligible: true,
      source: 'paid',
      reason: null,
      poolUsd: 6,
      paidPoolUsd: 6,
      operatorUsd: 0,
      spentUsd: 6,
      reservedUsd: 0,
      remainingUsd: 0,
      periodStart: '2026-12-10T00:00:00.000Z',
      periodEnd: '2027-01-10T00:00:00.000Z',
    };
    expect(fallbackState(base)).toBeNull();
    expect(fallbackState({ ...base, byokFallback: { enabled: true, ownKeyCalls: 3, ownKeyEstimatedUsd: 0.4 } })).toBe('own-key');
    expect(fallbackState({ ...base, byokFallback: { enabled: false, ownKeyCalls: 0, ownKeyEstimatedUsd: 0 } })).toBe('stop');
  });

  it('translates the platform LLM codes, also inside stored run and playground errors', () => {
    for (const code of ['LLM_KEY_REQUIRED', 'PLATFORM_LLM_QUOTA_EXCEEDED']) {
      expect(errorMessage({ status: 402, code, message: 'x' })).toBe(ERROR_TEXT[code]);
    }
    expect(errorMessage({ status: 422, code: 'PLATFORM_LLM_PRICE_UNKNOWN', message: 'x' })).toBe(ERROR_TEXT.PLATFORM_LLM_PRICE_UNKNOWN);
    expect(errorTextMessage('El workspace agotó el gasto de IA (código: PLATFORM_LLM_QUOTA_EXCEEDED)')).toBe(ERROR_TEXT.PLATFORM_LLM_QUOTA_EXCEEDED);
    expect(errorTextMessage('Las llaves LLM del servidor son solo para asientos de pago (código: LLM_KEY_REQUIRED)')).toBe(ERROR_TEXT.LLM_KEY_REQUIRED);
    expect(errorTextMessage('timeout del proveedor')).toBe('timeout del proveedor');
  });

  // The model fields suggest the model the server key serves (backend PLATFORM_LLM_PRICES).
  it('model fields suggest subq-savant-latest, not a model the server key cannot serve', () => {
    for (const file of ['planner.tsx', 'erd-lab.tsx', 'coder.tsx']) {
      const source = readFileSync(join(process.cwd(), 'src/components/islands/app', file), 'utf8');
      expect(source).toContain('placeholder="subq-savant-latest"');
      expect(source).not.toContain('gpt-4o-mini');
    }
  });
});

// S1 (Security review 2): a pending payment blocks a second checkout; the owner resumes it.
describe('checkout with a pending payment', () => {
  const pending = (invoiceUrl: unknown) => ({ status: 409, code: 'BILLING_PAYMENT_PENDING', message: 'x', details: { invoiceUrl } });
  it('translates BILLING_PAYMENT_PENDING and links only to a Stripe-hosted invoice', () => {
    expect(ERROR_TEXT.BILLING_PAYMENT_PENDING).toBeTruthy();
    expect(errorMessage(pending(null))).toBe(ERROR_TEXT.BILLING_PAYMENT_PENDING);
    expect(pendingInvoiceUrl(pending('https://invoice.stripe.com/i/acct_1/test_x'))).toBe('https://invoice.stripe.com/i/acct_1/test_x');
    expect(pendingInvoiceUrl(pending('https://evil.example.com/stripe.com'))).toBeNull();
    expect(pendingInvoiceUrl(pending(42))).toBeNull();
    expect(pendingInvoiceUrl({ status: 409, code: 'BILLING_SUBSCRIPTION_EXISTS', details: { invoiceUrl: 'https://invoice.stripe.com/i/x' } })).toBeNull();
    expect(pendingInvoiceUrl(undefined)).toBeNull();
  });
});
