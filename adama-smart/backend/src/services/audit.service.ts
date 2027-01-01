import crypto from 'crypto';
import type { StationDatabase } from '../types/database';
import type { AuditLog } from '../types/models';

export function appendAudit(
  db: StationDatabase,
  actor: { id: string; name: string; role: AuditLog['actorRole'] },
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
}
