import crypto from 'crypto';
import { saveDb } from '../database';
import { appendAudit } from './audit.service';
import type { StationDatabase } from '../types/database';

export function runEscalationCheck(db: StationDatabase): boolean {
  const thresholdMs = Math.max(1, db.settings.sosEscalationMinutes) * 60_000;
  const now = Date.now();
  let changed = false;

  for (const alert of db.sosAlerts) {
    if (alert.status === 'SOS Submitted' || alert.status === 'Alert Sent') {
      const elapsed = now - new Date(alert.createdAt).getTime();
      if (elapsed >= thresholdMs && alert.escalationLevel === 0) {
        alert.escalationLevel = 1;
        alert.escalatedAt = new Date().toISOString();
        alert.updatedAt = alert.escalatedAt;
        alert.deliveryLogs.push({
          channel: 'Police Dashboard',
          recipient: 'Senior City Police Duty Commander & Station Emergency Desk (Auto-Escalated)',
          status: 'Escalated',
          timestamp: alert.escalatedAt,
        });
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          targetRole: 'city_police',
          title: `ESCALATED SOS: ${alert.caseNumber}`,
          message: `Unacknowledged SOS from ${alert.driverName} (${alert.vehicleRegNumber}) escalated after ${db.settings.sosEscalationMinutes} min.`,
          category: 'SOS',
          read: false,
          createdAt: alert.escalatedAt,
        });
        appendAudit(
          db,
          { id: 'system', name: 'Escalation Monitor', role: 'system' },
          'SOS_AUTO_ESCALATED',
          'DriverEmergencyAlert',
          alert.caseNumber,
          `Escalated to Level 1 after ${db.settings.sosEscalationMinutes} minutes without police acknowledgment.`
        );
        changed = true;
      }
    }
  }
  if (changed) saveDb(db);
  return changed;
}
