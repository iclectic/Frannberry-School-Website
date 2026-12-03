import { createHash } from 'crypto';

export const AUDIT_GENESIS = 'frannberry-audit-genesis';

export interface AuditChainRow {
  id: string;
  userId: string;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  createdAt: Date;
  previousHash?: string | null;
  chainHash?: string | null;
}

export function auditPayload(previousHash: string, row: AuditChainRow): string {
  return [
    previousHash,
    row.id,
    row.userId,
    row.action,
    row.entity,
    row.entityId ?? '',
    row.details ?? '',
    row.ipAddress ?? '',
    row.createdAt.toISOString(),
  ].join('\n');
}

export function auditDigest(previousHash: string, row: AuditChainRow): string {
  return createHash('sha256').update(auditPayload(previousHash, row)).digest('hex');
}

/** Each row names the hash before it. Changing a stored row breaks the chain. */
export function verifyChain(rows: AuditChainRow[]): { intact: boolean; brokenId: string | null } {
  let previous = AUDIT_GENESIS;
  for (const row of rows) {
    if (!row.chainHash || row.previousHash !== previous || auditDigest(previous, row) !== row.chainHash) {
      return { intact: false, brokenId: row.id };
    }
    previous = row.chainHash;
  }
  return { intact: true, brokenId: null };
}
