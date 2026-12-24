// Single plan config of the frontend. Keep it identical to backend/src/billing/plans.ts
// (test/plans.test.ts pins the numbers).
//
// Cloud computing (the Coder's disposable sandbox) is sold per workspace as seats:
// one monthly Stripe subscription, one seat per member, all included minutes in one
// shared pool, hard cap without overage. Basic has no cloud computing.
// Each paid seat also adds a monthly amount of model calls on Intelligence's keys to
// one AI pool per workspace (hard stop). Everyone else brings their own model key.

export type PlanId = 'BASIC' | 'PLUS' | 'PRO' | 'ULTRA' | 'MAX';
export type SeatTier = Exclude<PlanId, 'BASIC'>;

export type Plan = {
  id: PlanId;
  name: string;
  priceUsdMonthly: number;
  /** Provisioned sandbox minutes per seat and billing period, added to the workspace pool. */
  includedMinutes: number;
  vcpus: number;
  memoryGb: number;
  /** Sandboxes one member with this seat can run at the same time. */
  maxConcurrent: number;
  /** Monthly USD of model calls on Intelligence's keys per seat, added to the workspace AI pool. */
  platformLlmUsdMonthly: number;
};

export const SEAT_TIERS: SeatTier[] = ['PLUS', 'PRO', 'ULTRA', 'MAX'];

// Listed prices include taxes (owner decision): Stripe charges exactly the listed amount.

export const PLANS: Record<PlanId, Plan> = {
  BASIC: { id: 'BASIC', name: 'Basic', priceUsdMonthly: 0, includedMinutes: 0, vcpus: 0, memoryGb: 0, maxConcurrent: 0, platformLlmUsdMonthly: 0 },
  PLUS: { id: 'PLUS', name: 'Plus', priceUsdMonthly: 19, includedMinutes: 300, vcpus: 1, memoryGb: 2, maxConcurrent: 1, platformLlmUsdMonthly: 6 },
  PRO: { id: 'PRO', name: 'Pro', priceUsdMonthly: 39, includedMinutes: 900, vcpus: 2, memoryGb: 4, maxConcurrent: 2, platformLlmUsdMonthly: 12 },
  ULTRA: { id: 'ULTRA', name: 'Ultra', priceUsdMonthly: 79, includedMinutes: 1800, vcpus: 4, memoryGb: 8, maxConcurrent: 3, platformLlmUsdMonthly: 24 },
  MAX: { id: 'MAX', name: 'Max', priceUsdMonthly: 159, includedMinutes: 4000, vcpus: 4, memoryGb: 8, maxConcurrent: 5, platformLlmUsdMonthly: 48 },
};

export const planList: Plan[] = [PLANS.BASIC, PLANS.PLUS, PLANS.PRO, PLANS.ULTRA, PLANS.MAX];

export type SeatCounts = Record<SeatTier, number>;
export const emptySeats = (): SeatCounts => ({ PLUS: 0, PRO: 0, ULTRA: 0, MAX: 0 });

/** Monthly price in USD for these seats (no team discount). */
export const seatsPrice = (seats: Partial<SeatCounts>): number =>
  SEAT_TIERS.reduce((total, tier) => total + PLANS[tier].priceUsdMonthly * (seats[tier] ?? 0), 0);

/** Pool minutes per full billing period for these seats. */
export const seatsMinutes = (seats: Partial<SeatCounts>): number =>
  SEAT_TIERS.reduce((total, tier) => total + PLANS[tier].includedMinutes * (seats[tier] ?? 0), 0);

export const seatCount = (seats: Partial<SeatCounts>): number => SEAT_TIERS.reduce((total, tier) => total + (seats[tier] ?? 0), 0);

/** USD of model calls on Intelligence's keys per full billing period for these seats. */
export const seatsAiUsd = (seats: Partial<SeatCounts>): number =>
  SEAT_TIERS.reduce((total, tier) => total + PLANS[tier].platformLlmUsdMonthly * (seats[tier] ?? 0), 0);
