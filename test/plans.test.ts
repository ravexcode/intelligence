import { describe, expect, it } from '@jest/globals';
import { PLANS, SEAT_TIERS, planList, seatCount, seatsMinutes, seatsPrice } from '../src/data/plans';
import { pricingFaqs } from '../src/data/pricing';
import { billingState, freeSeats, safeStripeUrl } from '../src/components/islands/app/billing';
import { sandboxLock } from '../src/components/islands/app/coder';
import { ERROR_TEXT, errorMessage, type CoderStatus, type SandboxAllowance } from '../src/lib/api';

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
    for (const banned of ['unlimited', 'sso', 'saml', 'dedicated', '14 days', 'priority support', 'runs per month', '/ yr', 'save 20%', 'credits']) {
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
