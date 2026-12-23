import { describe, expect, it } from '@jest/globals';
import type { InvitationPreview } from '../src/lib/api';
import { previewState } from '../src/components/islands/invite-accept';

const preview = (extra: Partial<InvitationPreview> = {}): InvitationPreview => ({
  workspace: { name: 'Acme', slug: 'acme' },
  role: 'MEMBER',
  email: 'a**@example.com',
  status: 'PENDING',
  expiresAt: '2026-12-30T00:00:00.000Z',
  invitedBy: { name: 'Ana' },
  ...extra,
});
const now = Date.parse('2026-12-22T00:00:00.000Z');

describe('previewState', () => {
  it('is open while pending and before it expires', () => {
    expect(previewState(preview(), now)).toBe('open');
  });

  it('treats a pending invitation past its date as expired, like the server does on accept', () => {
    expect(previewState(preview({ expiresAt: '2026-12-21T00:00:00.000Z' }), now)).toBe('expired');
    expect(previewState(preview({ status: 'EXPIRED' }), now)).toBe('expired');
  });

  it('reports accepted and revoked links', () => {
    expect(previewState(preview({ status: 'ACCEPTED' }), now)).toBe('accepted');
    expect(previewState(preview({ status: 'REVOKED' }), now)).toBe('revoked');
  });
});
