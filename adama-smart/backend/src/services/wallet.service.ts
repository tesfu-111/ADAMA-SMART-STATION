import type { StationDatabase } from '../types/database';
import type { DriverWallet } from '../types/models';

export function ensureDriverWallet(
  db: StationDatabase,
  driverId: string,
  driverName?: string,
  badgeCode?: string
): DriverWallet {
  let wallet = db.driverWallets.find((w) => w.driverId === driverId);
  if (!wallet) {
    const drv = db.drivers.find((d) => d.id === driverId);
    wallet = {
      driverId,
      driverName: driverName || drv?.fullName || 'Registered Driver',
      badgeCode: badgeCode || drv?.badgeCode,
      balanceEtb: 0,
      currency: 'ETB',
      totalToppedUpEtb: 0,
      totalDeductedEtb: 0,
      totalRefundedEtb: 0,
      updatedAt: new Date().toISOString(),
    };
    db.driverWallets.push(wallet);
  }
  return wallet;
}
