import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { auditDigest, verifyChain, type AuditChainRow } from './chain';

function row(partial: Partial<AuditChainRow> & Pick<AuditChainRow, 'id'>): AuditChainRow {
  return {
    userId: 'user-1',
    action: 'CREATE',
    entity: 'Result',
    entityId: 'result-1',
    details: 'Released a result to the family.',
    ipAddress: null,
    createdAt: new Date('2026-12-03T23:00:00.000Z'),
    ...partial,
  };
}

test('each audit row is tied to the hash before it', () => {
  const first = row({ id: 'a' });
  const firstHash = auditDigest('frannberry-audit-genesis', first);
  const second = row({ id: 'b', createdAt: new Date('2026-12-03T23:01:00.000Z'), details: 'Added a person who may collect a pupil.' });
  const secondHash = auditDigest(firstHash, second);
  const chain = [
    { ...first, previousHash: 'frannberry-audit-genesis', chainHash: firstHash },
    { ...second, previousHash: firstHash, chainHash: secondHash },
  ];
  assert.deepEqual(verifyChain(chain), { intact: true, brokenId: null });
  chain[0].details = 'Changed after it was stored.';
  assert.deepEqual(verifyChain(chain), { intact: false, brokenId: 'a' });
});

test('a missing link is not an intact chain', () => {
  const only = row({ id: 'c', previousHash: 'someone-elses-hash', chainHash: 'not-the-digest' });
  assert.equal(verifyChain([only]).intact, false);
  assert.equal(verifyChain([]).intact, true);
});
