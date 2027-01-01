import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../database';
import { type SessionPayload, verifyToken } from '../services/session.service';
import type { StoredUser } from '../types/database';
import type { UserRole } from '../types/models';

export interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionPayload?: SessionPayload;
}

export function attachUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (payload) {
      const db = getDb();
      const user = db.users.find((u) => u.id === payload.uid && u.status === 'Active');
      if (user) {
        req.currentUser = user;
        req.sessionPayload = payload;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}
