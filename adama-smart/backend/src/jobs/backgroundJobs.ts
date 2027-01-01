import { getDb, saveDb, setOnDbChangeListener } from '../database';
import { releaseExpiredSeatHolds } from '../services/booking.service';
import { LOGIN_WINDOW_MS, loginFailures, twoFactorChallenges } from '../services/loginSecurity.service';
import { reconcileScheduledNews } from '../services/news.service';
import { broadcastPublicStationUpdate } from '../services/realtime.service';
import { runEscalationCheck } from '../services/sos.service';

export function startBackgroundJobs(): void {
  // Push every data change to connected browsers
  setOnDbChangeListener((db) => {
    broadcastPublicStationUpdate(db);
  });

  // Background SOS escalation & scheduled news monitor every 30s
  setInterval(() => {
    try {
      const db = getDb();
      runEscalationCheck(db);
      reconcileScheduledNews(db);
    } catch {
      // ignore periodic check errors
    }
  }, 30_000);

  // Forget expired login lockouts and two-step verification challenges every 60s
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of loginFailures.entries()) {
      if (b.lockedUntil <= now && now - b.windowStart > LOGIN_WINDOW_MS) {
        loginFailures.delete(k);
      }
    }
    for (const [token, ch] of twoFactorChallenges.entries()) {
      if (ch.expiresAt <= now) {
        twoFactorChallenges.delete(token);
      }
    }
  }, 60_000);

  // Release expired seat holds every 30s
  const holdCleanupTimer = setInterval(() => {
    try {
      const db = getDb();
      if (releaseExpiredSeatHolds(db)) {
        saveDb(db);
      }
    } catch {
      // Ignore transient cleanup error
    }
  }, 30_000);
  holdCleanupTimer.unref?.();
}
