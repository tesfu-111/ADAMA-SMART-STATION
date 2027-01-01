import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';

// Notifications
export function listNotifications(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const items = db.notifications.filter(
    (n) => n.userId === user.id || n.targetRole === user.role || n.targetRole === 'all'
  );
  res.json({ notifications: items.slice(0, 30) });
}

export function markAllNotificationsRead(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  db.notifications.forEach((n) => {
    if (n.userId === user.id || n.targetRole === user.role || n.targetRole === 'all') {
      n.read = true;
    }
  });
  saveDb(db);
  res.json({ ok: true });
}
