import type { Origin, Prisma } from '@intelligence/database';
import type { Tx } from '../database/tenant.service.js';

export interface AuditEntry {
  organizationId: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  origin: Origin;
  /** Non-sensitive context only (ids, changed field NAMES). Never encrypted values. */
  metadata?: Prisma.InputJsonObject;
}

/**
 * Appends to `audit_logs` (append-only table) in the SAME transaction as the change,
 * so a change and its audit entry are committed or rolled back together.
 */
export async function audit(tx: Tx, entry: AuditEntry): Promise<void> {
  // createMany: plain INSERT without RETURNING. Members who may append to the trail can't
  // necessarily READ it (RLS: only owner/reviewer), and RETURNING would need that.
  await tx.auditLog.createMany({
    data: {
      organizationId: entry.organizationId,
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      origin: entry.origin,
      metadata: entry.metadata ?? {},
    },
  });
}
