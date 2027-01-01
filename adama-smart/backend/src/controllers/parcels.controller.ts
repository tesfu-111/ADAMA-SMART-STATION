import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import {
  computeParcelPrice,
  extractParcelCode,
  isActorAuthorizedForParcel,
  isEmployeeAuthorizedForParcel,
  normalizePhoneDigits,
  notifyParcelStakeholders,
  sanitizeParcel,
} from '../services/parcels.service';
import type { ParcelOperationsBundle } from '../types/api';
import type { StoredParcelShipment } from '../types/database';
import {
  PARCEL_CATEGORIES,
  PARCEL_PAYMENT_METHODS,
  PARCEL_SIZES,
  type ParcelCategory,
  type ParcelComplaint,
  type ParcelComplaintIssueType,
  type ParcelDeliveryStatus,
  type ParcelPaymentMethod,
  type ParcelPaymentRecord,
  type ParcelPricingRule,
  type ParcelScanEventType,
  type ParcelSize,
  type PublicParcelTrackingView,
} from '../types/models';
import { hashPassword, verifyPassword } from '../utils/security';

export function listParcelPricing(_req: Request, res: Response) {
  const db = getDb();
  res.json({
    pricingRules: db.parcelPricingRules.filter((r) => r.active),
    companies: db.companies
      .filter((c) => c.verificationStatus === 'Verified')
      .map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        assignedRouteIds: c.assignedRouteIds,
      })),
  });
}

export function estimateParcelPrice(req: Request, res: Response) {
  const { destinationCity, size, weightKg, serviceType } = req.body || {};
  if (
    typeof destinationCity !== 'string' ||
    !destinationCity.trim() ||
    !PARCEL_SIZES.includes(size) ||
    (serviceType !== 'Standard' && serviceType !== 'Express')
  ) {
    res.status(400).json({ error: 'Valid destination city, size, weight, and service type are required.' });
    return;
  }
  const db = getDb();
  res.json(computeParcelPrice(db, destinationCity, size, Number(weightKg) || 1, serviceType));
}

export function trackParcel(req: Request, res: Response) {
  const db = getDb();
  const targetCode = extractParcelCode(req.params.code);
  const parcel = db.parcels.find((p) => p.trackingNumber.toUpperCase() === targetCode);
  if (!parcel) {
    res.status(404).json({ error: 'No parcel found matching this tracking number or QR code.' });
    return;
  }
  const publicView: PublicParcelTrackingView = {
    trackingNumber: parcel.trackingNumber,
    qrPayload: parcel.qrPayload,
    status: parcel.status,
    originCity: parcel.originCity,
    destinationCity: parcel.destinationCity,
    destinationStation: parcel.destinationStation,
    category: parcel.category,
    size: parcel.size,
    weightKg: parcel.weightKg,
    serviceType: parcel.serviceType,
    fragile: parcel.fragile,
    companyName: parcel.companyName,
    vehicleRegNumber: parcel.vehicleRegNumber,
    paymentStatus: parcel.paymentStatus,
    estimatedPriceEtb: parcel.estimatedPriceEtb,
    incidentFlag: parcel.incidentFlag,
    deliveryConfirmation: parcel.deliveryConfirmation
      ? {
          receivedByName: parcel.deliveryConfirmation.receivedByName,
          deliveredAt: parcel.deliveryConfirmation.deliveredAt,
          otpVerified: parcel.deliveryConfirmation.otpVerified,
        }
      : undefined,
    scanHistory: parcel.scanHistory,
    createdAt: parcel.createdAt,
    updatedAt: parcel.updatedAt,
  };
  res.json({ parcel: publicView });
}

export function listMyParcels(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const userPhone = normalizePhoneDigits(user.phone);
  const sent = db.parcels.filter((p) => p.senderUserId === user.id).map(sanitizeParcel);
  const incoming = db.parcels
    .filter(
      (p) =>
        p.senderUserId !== user.id &&
        (p.recipientUserId === user.id || (Boolean(userPhone) && normalizePhoneDigits(p.recipientPhone) === userPhone))
    )
    .map(sanitizeParcel);
  const myParcelIds = new Set([...sent, ...incoming].map((p) => p.id));
  const payments = db.parcelPayments.filter((pay) => myParcelIds.has(pay.parcelId));
  const complaints = db.parcelComplaints.filter(
    (c) => c.submittedByUserId === user.id || myParcelIds.has(c.parcelId)
  );
  res.json({ sent, incoming, payments, complaints });
}

export function createParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const {
    senderName,
    senderPhone,
    senderCompanyName,
    recipientName,
    recipientPhone,
    destinationCity,
    packageDescription,
    category,
    size,
    weightKg,
    serviceType,
    declaredValueEtb,
    fragile,
    companyId,
  } = req.body || {};

  if (
    typeof senderName !== 'string' ||
    senderName.trim().length < 2 ||
    typeof senderPhone !== 'string' ||
    senderPhone.trim().length < 6 ||
    typeof recipientName !== 'string' ||
    recipientName.trim().length < 2 ||
    typeof recipientPhone !== 'string' ||
    recipientPhone.trim().length < 6 ||
    typeof destinationCity !== 'string' ||
    !destinationCity.trim() ||
    typeof packageDescription !== 'string' ||
    packageDescription.trim().length < 3 ||
    !PARCEL_CATEGORIES.includes(category) ||
    !PARCEL_SIZES.includes(size) ||
    (serviceType !== 'Standard' && serviceType !== 'Express')
  ) {
    res.status(400).json({
      error: 'Complete sender, recipient, destination city, package description, category, size, weight, and service type.',
    });
    return;
  }

  const numericWeight = Number(weightKg);
  if (!Number.isFinite(numericWeight) || numericWeight <= 0 || numericWeight > 500) {
    res.status(400).json({ error: 'Package weight must be between 0.1 kg and 500 kg.' });
    return;
  }

  const quote = computeParcelPrice(db, destinationCity, size, numericWeight, serviceType);
  const chosenCompany = companyId
    ? db.companies.find((c) => c.id === companyId && c.verificationStatus === 'Verified')
    : undefined;

  const seq = db.parcelCounter || db.parcels.length + 1;
  db.parcelCounter = seq + 1;
  const year = new Date().getUTCFullYear();
  const trackingNumber = `ADM-PKG-${year}-${String(seq).padStart(6, '0')}`;
  const id = `pcl-${crypto.randomUUID().slice(0, 8)}`;
  const qrPayload = `ADAMA-PARCEL|${trackingNumber}|${quote.destinationCity}|${id}`;
  const nowIso = new Date().toISOString();

  const recPhoneNorm = normalizePhoneDigits(recipientPhone);
  const matchedRecipient = db.users.find(
    (u) => normalizePhoneDigits(u.phone) && normalizePhoneDigits(u.phone) === recPhoneNorm
  );

  const parcel: StoredParcelShipment = {
    id,
    trackingNumber,
    qrPayload,
    senderUserId: user.id,
    senderName: senderName.trim(),
    senderPhone: senderPhone.trim(),
    senderCompanyName: typeof senderCompanyName === 'string' && senderCompanyName.trim() ? senderCompanyName.trim() : undefined,
    recipientUserId: matchedRecipient?.id,
    recipientName: recipientName.trim(),
    recipientPhone: recipientPhone.trim(),
    originCity: 'Adama',
    destinationCity: quote.destinationCity,
    destinationStation: quote.stationName,
    packageDescription: packageDescription.trim(),
    category: category as ParcelCategory,
    size: size as ParcelSize,
    weightKg: Math.round(numericWeight * 10) / 10,
    serviceType,
    declaredValueEtb: Number.isFinite(Number(declaredValueEtb)) && Number(declaredValueEtb) > 0 ? Math.round(Number(declaredValueEtb)) : undefined,
    fragile: Boolean(fragile),
    estimatedPriceEtb: quote.totalEtb,
    finalPriceEtb: quote.totalEtb,
    paymentStatus: 'Unpaid',
    companyId: chosenCompany?.id,
    companyName: chosenCompany?.name,
    status: 'Request Submitted',
    scanHistory: [
      {
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Request Submitted',
        statusAfter: 'Request Submitted',
        location: 'Adama Smart Station — Sender Portal',
        notes: `${serviceType} parcel (${Math.round(numericWeight * 10) / 10} kg, ${size}) submitted for ${quote.destinationCity}.`,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.parcels.unshift(parcel);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'station_admin',
    title: `New Parcel Request: ${trackingNumber}`,
    message: `${parcel.senderName} requested ${serviceType} delivery (${parcel.weightKg} kg) to ${parcel.destinationCity}.`,
    category: 'Parcel',
    parcelId: parcel.id,
    trackingNumber,
    read: false,
    createdAt: nowIso,
  });
  if (chosenCompany) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'company_admin',
      title: `Parcel Request for ${chosenCompany.name}: ${trackingNumber}`,
      message: `Destination: ${parcel.destinationCity} · Weight: ${parcel.weightKg} kg · Est. ${parcel.estimatedPriceEtb} ETB.`,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber,
      read: false,
      createdAt: nowIso,
    });
  }
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_REQUEST_CREATED',
    'ParcelShipment',
    trackingNumber,
    `Created ${serviceType} parcel to ${parcel.destinationCity} (${parcel.estimatedPriceEtb} ETB).`
  );
  saveDb(db);
  res.status(201).json({ parcel: sanitizeParcel(parcel) });
}

export function payForParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id || p.trackingNumber === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  const isStaff = ['station_employee', 'station_admin', 'super_admin'].includes(user.role);
  if (parcel.senderUserId !== user.id && !isStaff) {
    res.status(403).json({ error: 'Only the sender or authorized station staff can record payment.' });
    return;
  }
  if (parcel.status === 'Cancelled') {
    res.status(400).json({ error: 'Cannot pay for a cancelled parcel.' });
    return;
  }
  if (parcel.paymentStatus === 'Paid') {
    res.status(409).json({ error: 'This parcel is already marked Paid.' });
    return;
  }
  const { method, transactionRef } = req.body || {};
  if (!PARCEL_PAYMENT_METHODS.includes(method)) {
    res.status(400).json({ error: 'Select a valid payment method (Cash at Station, Telebirr, CBE Birr, Chapa Digital, or Bank Transfer).' });
    return;
  }
  if (method !== 'Cash at Station' && typeof transactionRef === 'string' && transactionRef.trim().length > 0 && transactionRef.trim().length < 4) {
    res.status(400).json({ error: 'Provide a valid digital transaction reference (min 4 characters).' });
    return;
  }

  const nowIso = new Date().toISOString();
  const year = new Date().getUTCFullYear();
  const rcpSeq = db.parcelPayments.length + 1;
  const receiptNumber = `ADM-RCP-${year}-${String(rcpSeq).padStart(6, '0')}`;
  const payment: ParcelPaymentRecord = {
    id: `ppay-${crypto.randomUUID().slice(0, 8)}`,
    receiptNumber,
    parcelId: parcel.id,
    trackingNumber: parcel.trackingNumber,
    amountEtb: parcel.finalPriceEtb,
    method: method as ParcelPaymentMethod,
    status: 'Paid',
    transactionRef:
      typeof transactionRef === 'string' && transactionRef.trim()
        ? transactionRef.trim()
        : method === 'Cash at Station'
        ? `CASH-${receiptNumber.slice(-6)}`
        : `DIG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    paidByName: parcel.senderName,
    recordedByUserId: user.id,
    recordedByName: user.fullName,
    paidAt: nowIso,
  };

  db.parcelPayments.unshift(payment);
  parcel.paymentStatus = 'Paid';
  parcel.paymentMethod = payment.method;
  parcel.receiptNumber = receiptNumber;
  parcel.updatedAt = nowIso;

  notifyParcelStakeholders(
    db,
    parcel,
    `Payment Receipt ${receiptNumber}`,
    `Payment of ${payment.amountEtb} ETB via ${payment.method} confirmed for parcel ${parcel.trackingNumber}.`
  );
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_PAYMENT_RECORDED',
    'ParcelPaymentRecord',
    receiptNumber,
    `Paid ${payment.amountEtb} ETB via ${payment.method} for ${parcel.trackingNumber}.`
  );
  saveDb(db);
  res.status(201).json({ parcel: sanitizeParcel(parcel), payment });
}

export function createParcelComplaint(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id || p.trackingNumber === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (!isActorAuthorizedForParcel(user, parcel)) {
    res.status(403).json({ error: 'You are not authorized to submit a complaint for this parcel.' });
    return;
  }
  const { issueType, description } = req.body || {};
  const validIssues: ParcelComplaintIssueType[] = [
    'Delayed',
    'Damaged',
    'Missing / Lost',
    'Overcharged',
    'Wrong Delivery',
    'Other',
  ];
  if (!validIssues.includes(issueType) || typeof description !== 'string' || description.trim().length < 6) {
    res.status(400).json({ error: 'Select an issue type and provide a description (min 6 characters).' });
    return;
  }

  const nowIso = new Date().toISOString();
  const complaint: ParcelComplaint = {
    id: `pcmp-${crypto.randomUUID().slice(0, 8)}`,
    complaintCode: `ADM-CMP-${String(db.parcelComplaints.length + 101)}`,
    parcelId: parcel.id,
    trackingNumber: parcel.trackingNumber,
    submittedByUserId: user.id,
    submittedByName: user.fullName,
    submittedByRole: user.role,
    issueType,
    description: description.trim(),
    status: 'Open',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.parcelComplaints.unshift(complaint);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'station_admin',
    title: `Parcel Complaint ${complaint.complaintCode}`,
    message: `${issueType} reported on ${parcel.trackingNumber} by ${user.fullName}.`,
    category: 'Parcel',
    parcelId: parcel.id,
    trackingNumber: parcel.trackingNumber,
    read: false,
    createdAt: nowIso,
  });
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_COMPLAINT_SUBMITTED',
    'ParcelComplaint',
    complaint.complaintCode,
    `Submitted ${issueType} complaint for ${parcel.trackingNumber}.`
  );
  saveDb(db);
  res.status(201).json({ complaint });
}

export function getParcelOperations(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;

  let scopedParcels = db.parcels;
  if (user.role === 'company_admin') {
    scopedParcels = db.parcels.filter((p) => !p.companyId || p.companyId === user.companyId);
  } else if (user.role === 'driver') {
    scopedParcels = db.parcels.filter(
      (p) =>
        p.driverId === user.driverId ||
        (p.companyId === user.companyId &&
          ['Approved', 'Driver Assigned', 'Package Received', 'Ready for Transport', 'In Transit', 'Delayed'].includes(
            p.status
          ))
    );
  } else if (user.role === 'station_employee') {
    scopedParcels = db.parcels.filter((p) => isEmployeeAuthorizedForParcel(user, p));
  }

  const scopedIds = new Set(scopedParcels.map((p) => p.id));
  const sanitizedParcels = scopedParcels.map(sanitizeParcel);
  const scopedPayments = db.parcelPayments.filter((pay) => scopedIds.has(pay.parcelId));
  const scopedComplaints = db.parcelComplaints.filter((c) => scopedIds.has(c.parcelId));

  const verifiedVehicles = db.vehicles
    .filter((v) => v.verificationStatus === 'Verified' && (user.role !== 'company_admin' || v.companyId === user.companyId))
    .map((v) => ({
      id: v.id,
      registrationNumber: v.registrationNumber,
      vehicleType: v.vehicleType,
      companyId: v.companyId,
      verificationStatus: v.verificationStatus,
      stationPresenceStatus: v.stationPresenceStatus,
    }));

  const verifiedDrivers = db.drivers
    .filter((d) => d.verificationStatus === 'Verified' && (user.role !== 'company_admin' || d.companyId === user.companyId))
    .map((d) => ({
      id: d.id,
      fullName: d.fullName,
      phone: d.phone,
      companyId: d.companyId,
      assignedVehicleId: d.assignedVehicleId,
      verificationStatus: d.verificationStatus,
    }));

  const activeSchedules = db.schedules
    .filter(
      (s) =>
        s.published &&
        s.status !== 'Arrived' &&
        s.status !== 'Cancelled' &&
        (user.role !== 'company_admin' || s.companyId === user.companyId)
    )
    .map((s) => {
      const route = db.routes.find((r) => r.id === s.routeId);
      const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
      const driver = db.drivers.find((d) => d.id === s.driverId);
      return {
        ...s,
        route,
        vehicleRegNumber: vehicle?.registrationNumber,
        driverName: driver?.fullName,
      };
    });

  const stats = {
    totalRequests: sanitizedParcels.length,
    awaitingApproval: sanitizedParcels.filter((p) =>
      ['Request Submitted', 'Pending Approval'].includes(p.status)
    ).length,
    inTransit: sanitizedParcels.filter((p) =>
      ['Driver Assigned', 'Package Received', 'Ready for Transport', 'In Transit'].includes(p.status)
    ).length,
    awaitingCollection: sanitizedParcels.filter((p) =>
      ['Arrived at Destination', 'Ready for Collection'].includes(p.status)
    ).length,
    delivered: sanitizedParcels.filter((p) => p.status === 'Delivered').length,
    delayedOrMissing: sanitizedParcels.filter((p) =>
      ['Delayed', 'Reported Missing'].includes(p.status)
    ).length,
    paidRevenueEtb: sanitizedParcels
      .filter((p) => p.paymentStatus === 'Paid')
      .reduce((sum, p) => sum + p.finalPriceEtb, 0),
    unpaidAmountEtb: sanitizedParcels
      .filter((p) => p.paymentStatus !== 'Paid' && p.status !== 'Cancelled')
      .reduce((sum, p) => sum + p.finalPriceEtb, 0),
    openComplaints: scopedComplaints.filter((c) => c.status !== 'Resolved').length,
  };

  const payload: ParcelOperationsBundle = {
    parcels: sanitizedParcels,
    pricingRules: db.parcelPricingRules,
    payments: scopedPayments,
    complaints: scopedComplaints,
    companies: db.companies
      .filter((c) => c.verificationStatus === 'Verified')
      .map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        verificationStatus: c.verificationStatus,
      })),
    vehicles: verifiedVehicles,
    drivers: verifiedDrivers,
    schedules: activeSchedules,
    stats,
  };
  res.json(payload);
}

export function acceptOrRejectParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (user.role === 'company_admin' && parcel.companyId && parcel.companyId !== user.companyId) {
    res.status(403).json({ error: 'This parcel belongs to another transport company.' });
    return;
  }
  if (
    user.role === 'driver' &&
    parcel.driverId !== user.driverId &&
    parcel.companyId !== user.companyId
  ) {
    res.status(403).json({ error: 'You can only respond to deliveries assigned to your company or driver profile.' });
    return;
  }

  const { action, reason, companyId, vehicleId, driverId } = req.body || {};
  const nowIso = new Date().toISOString();

  if (action === 'accept') {
    const resolvedCompanyId =
      user.role === 'company_admin' || user.role === 'driver'
        ? user.companyId
        : companyId || parcel.companyId;
    const company = resolvedCompanyId ? db.companies.find((c) => c.id === resolvedCompanyId) : undefined;
    if (company) {
      parcel.companyId = company.id;
      parcel.companyName = company.name;
    }

    const chosenDriver =
      user.role === 'driver' && user.driverId
        ? db.drivers.find((d) => d.id === user.driverId)
        : driverId
        ? db.drivers.find((d) => d.id === driverId)
        : undefined;
    const chosenVehicle =
      vehicleId
        ? db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified')
        : chosenDriver?.assignedVehicleId
        ? db.vehicles.find((v) => v.id === chosenDriver.assignedVehicleId && v.verificationStatus === 'Verified')
        : undefined;

    if (chosenDriver) {
      parcel.driverId = chosenDriver.id;
      parcel.driverName = chosenDriver.fullName;
    }
    if (chosenVehicle) {
      parcel.vehicleId = chosenVehicle.id;
      parcel.vehicleRegNumber = chosenVehicle.registrationNumber;
    }

    parcel.status = parcel.driverId ? 'Driver Assigned' : 'Approved';
    parcel.rejectionReason = undefined;
    parcel.updatedAt = nowIso;
    parcel.scanHistory.unshift({
      id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
      eventType: parcel.driverId ? 'Driver Assigned' : 'Request Approved',
      statusAfter: parcel.status,
      location: 'Adama Smart Station — Operations Desk',
      notes: parcel.driverId
        ? `Accepted and assigned to driver ${parcel.driverName} (${parcel.vehicleRegNumber || 'Vehicle TBD'}).`
        : `Approved by ${user.fullName}${parcel.companyName ? ` (${parcel.companyName})` : ''}.`,
      vehicleRegNumber: parcel.vehicleRegNumber,
      scannedByUserId: user.id,
      scannedByName: user.fullName,
      scannedByRole: user.role,
      timestamp: nowIso,
    });

    notifyParcelStakeholders(
      db,
      parcel,
      `Parcel ${parcel.status}: ${parcel.trackingNumber}`,
      `Your parcel to ${parcel.destinationCity} has been approved${parcel.companyName ? ` by ${parcel.companyName}` : ''}. Drop off at Adama Station parcel counter.`
    );
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_ACCEPTED',
      'ParcelShipment',
      parcel.trackingNumber,
      `Updated status to ${parcel.status}.`
    );
    saveDb(db);
    res.json({ parcel: sanitizeParcel(parcel) });
    return;
  }

  if (action === 'reject') {
    const cleanReason = typeof reason === 'string' && reason.trim().length >= 3 ? reason.trim() : 'Capacity or schedule unavailable';
    if (user.role === 'driver' && parcel.driverId === user.driverId) {
      // Driver rejects assignment -> return to Approved so company can assign another driver
      parcel.driverId = undefined;
      parcel.driverName = undefined;
      parcel.vehicleId = undefined;
      parcel.vehicleRegNumber = undefined;
      parcel.status = 'Approved';
      parcel.updatedAt = nowIso;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Status Update',
        statusAfter: 'Approved',
        location: 'Adama Smart Station',
        notes: `Driver declined assignment: ${cleanReason}. Re-queued for driver assignment.`,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });
    } else {
      parcel.status = 'Cancelled';
      parcel.rejectionReason = cleanReason;
      parcel.updatedAt = nowIso;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Status Update',
        statusAfter: 'Cancelled',
        location: 'Adama Smart Station',
        notes: `Delivery request rejected: ${cleanReason}`,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });
      notifyParcelStakeholders(
        db,
        parcel,
        `Parcel Request Declined: ${parcel.trackingNumber}`,
        `Parcel request to ${parcel.destinationCity} was declined (${cleanReason}).`
      );
    }
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_REJECTED',
      'ParcelShipment',
      parcel.trackingNumber,
      cleanReason
    );
    saveDb(db);
    res.json({ parcel: sanitizeParcel(parcel) });
    return;
  }

  res.status(400).json({ error: 'Action must be "accept" or "reject".' });
}

export function assignParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (user.role === 'company_admin' && parcel.companyId && parcel.companyId !== user.companyId) {
    res.status(403).json({ error: 'Forbidden for parcels belonging to another company.' });
    return;
  }
  const { companyId, vehicleId, driverId, scheduleId } = req.body || {};
  const resolvedCompanyId = user.role === 'company_admin' ? user.companyId : companyId || parcel.companyId;
  const company = db.companies.find((c) => c.id === resolvedCompanyId && c.verificationStatus === 'Verified');
  const vehicle = db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified');
  const driver = db.drivers.find((d) => d.id === driverId && d.verificationStatus === 'Verified');
  if (!company || !vehicle || !driver) {
    res.status(400).json({ error: 'Select a verified transport company, verified vehicle, and verified driver.' });
    return;
  }

  const nowIso = new Date().toISOString();
  parcel.companyId = company.id;
  parcel.companyName = company.name;
  parcel.vehicleId = vehicle.id;
  parcel.vehicleRegNumber = vehicle.registrationNumber;
  parcel.driverId = driver.id;
  parcel.driverName = driver.fullName;
  parcel.scheduleId = typeof scheduleId === 'string' && scheduleId ? scheduleId : undefined;
  if (['Request Submitted', 'Pending Approval', 'Approved'].includes(parcel.status)) {
    parcel.status = 'Driver Assigned';
  }
  parcel.updatedAt = nowIso;
  parcel.scanHistory.unshift({
    id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
    eventType: 'Driver Assigned',
    statusAfter: parcel.status,
    location: 'Adama Smart Station — Dispatch Desk',
    notes: `Assigned to ${company.name} · Vehicle ${vehicle.registrationNumber} · Driver ${driver.fullName}.`,
    vehicleRegNumber: vehicle.registrationNumber,
    scannedByUserId: user.id,
    scannedByName: user.fullName,
    scannedByRole: user.role,
    timestamp: nowIso,
  });

  if (driver.userId) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: driver.userId,
      title: `New Parcel Assignment: ${parcel.trackingNumber}`,
      message: `Load ${parcel.weightKg} kg parcel (${parcel.category}) bound for ${parcel.destinationCity} on ${vehicle.registrationNumber}.`,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      read: false,
      createdAt: nowIso,
    });
  }
  notifyParcelStakeholders(
    db,
    parcel,
    `Carrier Assigned: ${parcel.trackingNumber}`,
    `Assigned to ${company.name} (${vehicle.registrationNumber}) for delivery to ${parcel.destinationCity}.`
  );
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_ASSIGNED',
    'ParcelShipment',
    parcel.trackingNumber,
    `Assigned to ${company.name} / ${vehicle.registrationNumber} / ${driver.fullName}.`
  );
  saveDb(db);
  res.json({ parcel: sanitizeParcel(parcel) });
}

export function scanParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const { code, eventAction, location, notes, vehicleId } = req.body || {};
  const targetCode = extractParcelCode(code);
  if (!targetCode) {
    res.status(400).json({ error: 'Parcel tracking code or QR payload is required.' });
    return;
  }
  const parcel = db.parcels.find((p) => p.trackingNumber.toUpperCase() === targetCode);
  if (!parcel) {
    res.status(404).json({ error: `Parcel ${targetCode} not found.` });
    return;
  }
  if (!isActorAuthorizedForParcel(user, parcel)) {
    res.status(403).json({ error: 'You are not authorized to scan or update this parcel.' });
    return;
  }
  if (parcel.status === 'Cancelled' || parcel.status === 'Delivered') {
    res.status(400).json({ error: `Cannot scan parcel in status "${parcel.status}".` });
    return;
  }

  const map: Record<
    string,
    { eventType: ParcelScanEventType; statusAfter: ParcelDeliveryStatus; defaultLoc: string; notifTitle: string; notifMsg: string }
  > = {
    received_adama: {
      eventType: 'Package Received at Adama Station',
      statusAfter: 'Package Received',
      defaultLoc: 'Adama Smart Station — Parcel Intake Bay',
      notifTitle: `Package Received at Adama: ${parcel.trackingNumber}`,
      notifMsg: `Your package has been scanned and received at Adama Smart Station for ${parcel.destinationCity}.`,
    },
    ready_transport: {
      eventType: 'Status Update',
      statusAfter: 'Ready for Transport',
      defaultLoc: 'Adama Smart Station — Loading Bay',
      notifTitle: `Ready for Transport: ${parcel.trackingNumber}`,
      notifMsg: `Parcel is sorted and ready for vehicle loading to ${parcel.destinationCity}.`,
    },
    loaded_vehicle: {
      eventType: 'Loaded into Vehicle',
      statusAfter: 'In Transit',
      defaultLoc: 'Adama Smart Station — Departure Gate',
      notifTitle: `Package Dispatched: ${parcel.trackingNumber}`,
      notifMsg: `Parcel has been loaded into vehicle ${parcel.vehicleRegNumber || 'verified carrier'} and is now In Transit to ${parcel.destinationCity}.`,
    },
    transferred: {
      eventType: 'Transferred Between Stations',
      statusAfter: 'In Transit',
      defaultLoc: 'Intercity Transfer Hub',
      notifTitle: `Transit Transfer Update: ${parcel.trackingNumber}`,
      notifMsg: `Parcel scanned during station transfer toward ${parcel.destinationCity}.`,
    },
    arrived_destination: {
      eventType: 'Arrived at Destination Station',
      statusAfter: 'Arrived at Destination',
      defaultLoc: parcel.destinationStation,
      notifTitle: `Package Arrived at ${parcel.destinationCity}: ${parcel.trackingNumber}`,
      notifMsg: `Your package has arrived at ${parcel.destinationStation}. Processing for recipient collection.`,
    },
    ready_collection: {
      eventType: 'Ready for Collection',
      statusAfter: 'Ready for Collection',
      defaultLoc: `${parcel.destinationStation} — Collection Counter`,
      notifTitle: `Ready for Collection: ${parcel.trackingNumber}`,
      notifMsg: `Your package is ready for pickup at ${parcel.destinationStation}. Recipient must present ID and verification OTP.`,
    },
  };

  const spec = map[String(eventAction || '')];
  if (!spec) {
    res.status(400).json({ error: 'Invalid QR scan event action.' });
    return;
  }

  if (vehicleId && typeof vehicleId === 'string') {
    const veh = db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified');
    if (veh) {
      parcel.vehicleId = veh.id;
      parcel.vehicleRegNumber = veh.registrationNumber;
    }
  }

  const nowIso = new Date().toISOString();
  parcel.status = spec.statusAfter;
  parcel.updatedAt = nowIso;
  const resolvedLocation =
    typeof location === 'string' && location.trim() ? location.trim() : spec.defaultLoc;
  parcel.scanHistory.unshift({
    id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
    eventType: spec.eventType,
    statusAfter: spec.statusAfter,
    location: resolvedLocation,
    notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
    vehicleRegNumber: parcel.vehicleRegNumber,
    scannedByUserId: user.id,
    scannedByName: user.fullName,
    scannedByRole: user.role,
    timestamp: nowIso,
  });

  notifyParcelStakeholders(db, parcel, spec.notifTitle, spec.notifMsg);
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_QR_SCANNED',
    'ParcelShipment',
    parcel.trackingNumber,
    `${spec.eventType} at ${resolvedLocation} -> ${spec.statusAfter}.`
  );
  saveDb(db);
  res.json({ parcel: sanitizeParcel(parcel), message: `${spec.eventType} recorded (${parcel.trackingNumber}).` });
}

export function reportParcelIncident(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (!isActorAuthorizedForParcel(user, parcel)) {
    res.status(403).json({ error: 'You are not authorized to report an incident on this parcel.' });
    return;
  }
  const { incidentType, note, location } = req.body || {};
  if (!['Lost', 'Damaged', 'Delayed'].includes(incidentType) || typeof note !== 'string' || note.trim().length < 4) {
    res.status(400).json({ error: 'Select Lost, Damaged, or Delayed and provide an explanation (min 4 characters).' });
    return;
  }

  const nowIso = new Date().toISOString();
  parcel.incidentFlag = {
    type: incidentType,
    note: note.trim(),
    reportedByName: user.fullName,
    reportedAt: nowIso,
  };
  parcel.status = incidentType === 'Lost' ? 'Reported Missing' : 'Delayed';
  parcel.updatedAt = nowIso;
  parcel.scanHistory.unshift({
    id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
    eventType: 'Incident Reported',
    statusAfter: parcel.status,
    location: typeof location === 'string' && location.trim() ? location.trim() : 'Transit / Station Checkpoint',
    notes: `${incidentType}: ${note.trim()}`,
    vehicleRegNumber: parcel.vehicleRegNumber,
    scannedByUserId: user.id,
    scannedByName: user.fullName,
    scannedByRole: user.role,
    timestamp: nowIso,
  });

  notifyParcelStakeholders(
    db,
    parcel,
    `Parcel Alert (${parcel.status}): ${parcel.trackingNumber}`,
    `${incidentType} reported by ${user.fullName}: ${note.trim()}`
  );
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'station_admin',
    title: `Parcel ${parcel.status}: ${parcel.trackingNumber}`,
    message: `${incidentType} reported by ${user.fullName}: ${note.trim()}`,
    category: 'Parcel',
    parcelId: parcel.id,
    trackingNumber: parcel.trackingNumber,
    read: false,
    createdAt: nowIso,
  });
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_INCIDENT_REPORTED',
    'ParcelShipment',
    parcel.trackingNumber,
    `${incidentType}: ${note.trim()}`
  );
  saveDb(db);
  res.json({ parcel: sanitizeParcel(parcel) });
}

export function sendRecipientOtp(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (!isEmployeeAuthorizedForParcel(user, parcel)) {
    res.status(403).json({ error: 'You are not assigned to this parcel destination station.' });
    return;
  }
  if (parcel.status === 'Delivered' || parcel.status === 'Cancelled') {
    res.status(400).json({ error: `Cannot issue collection OTP for parcel in status "${parcel.status}".` });
    return;
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
  parcel.recipientOtpHash = hashPassword(otp);
  parcel.recipientOtpExpiresAt = expiresAt;
  parcel.updatedAt = new Date().toISOString();

  const recNorm = normalizePhoneDigits(parcel.recipientPhone);
  const recUser =
    (parcel.recipientUserId ? db.users.find((u) => u.id === parcel.recipientUserId) : undefined) ||
    db.users.find((u) => normalizePhoneDigits(u.phone) && normalizePhoneDigits(u.phone) === recNorm);
  if (recUser) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: recUser.id,
      title: `Collection Verification OTP: ${parcel.trackingNumber}`,
      message: `Present code ${otp} at ${parcel.destinationStation} to collect your parcel. Valid for 15 minutes.`,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      read: false,
      createdAt: parcel.updatedAt,
    });
  }

  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_OTP_ISSUED',
    'ParcelShipment',
    parcel.trackingNumber,
    `Generated recipient phone verification OTP for ${parcel.recipientName}.`
  );
  saveDb(db);
  const maskedPhone =
    parcel.recipientPhone.length > 4
      ? `${parcel.recipientPhone.slice(0, 5)}***${parcel.recipientPhone.slice(-3)}`
      : '***';
  res.json({
    ok: true,
    maskedPhone,
    expiresAt,
    demoOtpPreview: otp,
  });
}

export function releaseParcel(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const parcel = db.parcels.find((p) => p.id === req.params.id);
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (!isEmployeeAuthorizedForParcel(user, parcel)) {
    res.status(403).json({ error: 'You are not assigned to release parcels for this destination station.' });
    return;
  }
  if (parcel.status === 'Delivered' || parcel.status === 'Cancelled') {
    res.status(400).json({ error: `Parcel is already ${parcel.status}.` });
    return;
  }

  const {
    trackingCode,
    receivedByName,
    receiverIdRef,
    receiverPhone,
    otpCode,
    bypassOtpOffline,
    notes,
  } = req.body || {};

  const suppliedCode = extractParcelCode(trackingCode);
  if (!suppliedCode || suppliedCode !== parcel.trackingNumber.toUpperCase()) {
    res.status(400).json({ error: 'Verify the exact parcel tracking number or scan the package QR code first.' });
    return;
  }
  if (
    typeof receivedByName !== 'string' ||
    receivedByName.trim().length < 2 ||
    typeof receiverIdRef !== 'string' ||
    receiverIdRef.trim().length < 3 ||
    typeof receiverPhone !== 'string' ||
    receiverPhone.trim().length < 6
  ) {
    res.status(400).json({ error: 'Recipient full name, ID document reference, and phone number are required.' });
    return;
  }

  let otpVerified = false;
  if (parcel.recipientOtpHash) {
    if (!bypassOtpOffline) {
      if (typeof otpCode !== 'string' || !otpCode.trim()) {
        res.status(400).json({ error: 'Enter the 6-digit recipient verification OTP.' });
        return;
      }
      if (parcel.recipientOtpExpiresAt && Date.now() > new Date(parcel.recipientOtpExpiresAt).getTime()) {
        res.status(400).json({ error: 'Recipient OTP has expired. Issue a fresh verification code.' });
        return;
      }
      if (!verifyPassword(otpCode.trim(), parcel.recipientOtpHash)) {
        res.status(400).json({ error: 'Invalid recipient verification OTP code.' });
        return;
      }
      otpVerified = true;
    }
  } else if (!bypassOtpOffline) {
    res.status(400).json({ error: 'Send and verify the recipient phone OTP, or confirm offline ID verification if SMS is unavailable.' });
    return;
  }

  const nowIso = new Date().toISOString();
  parcel.recipientOtpVerifiedAt = otpVerified ? nowIso : undefined;
  parcel.recipientOtpHash = undefined;
  parcel.status = 'Delivered';
  parcel.deliveryConfirmation = {
    receivedByName: receivedByName.trim(),
    receiverIdRef: receiverIdRef.trim(),
    receiverPhone: receiverPhone.trim(),
    otpVerified,
    confirmedByUserId: user.id,
    confirmedByName: user.fullName,
    confirmedByRole: user.role,
    deliveredAt: nowIso,
    notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
  };
  parcel.updatedAt = nowIso;
  parcel.scanHistory.unshift({
    id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
    eventType: 'Released to Recipient',
    statusAfter: 'Delivered',
    location: `${parcel.destinationStation} — Release Counter`,
    notes: `Released to ${receivedByName.trim()} (ID: ${receiverIdRef.trim()})${otpVerified ? ' · OTP Verified' : ' · Physical ID Verified'}.`,
    vehicleRegNumber: parcel.vehicleRegNumber,
    scannedByUserId: user.id,
    scannedByName: user.fullName,
    scannedByRole: user.role,
    timestamp: nowIso,
  });

  notifyParcelStakeholders(
    db,
    parcel,
    `Package Delivered: ${parcel.trackingNumber}`,
    `Parcel ${parcel.trackingNumber} was successfully collected by ${receivedByName.trim()} at ${parcel.destinationStation}.`
  );
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_RELEASED_TO_RECIPIENT',
    'ParcelShipment',
    parcel.trackingNumber,
    `Delivered to ${receivedByName.trim()} (ID ${receiverIdRef.trim()}, OTP=${otpVerified}).`
  );
  saveDb(db);
  res.json({ parcel: sanitizeParcel(parcel) });
}

export function createParcelPricing(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const {
    destinationCity,
    stationName,
    baseFeeEtb,
    perKgEtb,
    sizeMultipliers,
    expressMultiplier,
    estimatedTransitHoursStandard,
    estimatedTransitHoursExpress,
  } = req.body || {};
  if (
    typeof destinationCity !== 'string' ||
    destinationCity.trim().length < 2 ||
    typeof stationName !== 'string' ||
    stationName.trim().length < 3 ||
    Number(baseFeeEtb) <= 0 ||
    Number(perKgEtb) <= 0
  ) {
    res.status(400).json({ error: 'Valid destination city, station name, base fee, and per-kg rate are required.' });
    return;
  }
  const existing = db.parcelPricingRules.find(
    (r) => r.destinationCity.toLowerCase() === destinationCity.trim().toLowerCase()
  );
  if (existing) {
    res.status(409).json({ error: 'A pricing rule for this destination city already exists. Edit it instead.' });
    return;
  }
  const rule: ParcelPricingRule = {
    id: `prule-${crypto.randomUUID().slice(0, 8)}`,
    destinationCity: destinationCity.trim(),
    stationName: stationName.trim(),
    baseFeeEtb: Math.round(Number(baseFeeEtb)),
    perKgEtb: Math.round(Number(perKgEtb)),
    sizeMultipliers: {
      Small: Number(sizeMultipliers?.Small) > 0 ? Number(sizeMultipliers.Small) : 1,
      Medium: Number(sizeMultipliers?.Medium) > 0 ? Number(sizeMultipliers.Medium) : 1.25,
      Large: Number(sizeMultipliers?.Large) > 0 ? Number(sizeMultipliers.Large) : 1.6,
      'Extra Large': Number(sizeMultipliers?.['Extra Large']) > 0 ? Number(sizeMultipliers['Extra Large']) : 2.1,
    },
    expressMultiplier: Number(expressMultiplier) >= 1 ? Number(expressMultiplier) : 1.45,
    estimatedTransitHoursStandard: Math.max(1, Math.round(Number(estimatedTransitHoursStandard) || 4)),
    estimatedTransitHoursExpress: Math.max(1, Math.round(Number(estimatedTransitHoursExpress) || 3)),
    active: true,
    updatedAt: new Date().toISOString(),
    updatedBy: user.fullName,
  };
  db.parcelPricingRules.push(rule);
  appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'PARCEL_PRICING_CREATED', 'ParcelPricingRule', rule.destinationCity, `Base ${rule.baseFeeEtb} ETB, ${rule.perKgEtb} ETB/kg.`);
  saveDb(db);
  res.status(201).json({ pricingRule: rule });
}

export function updateParcelPricing(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const rule = db.parcelPricingRules.find((r) => r.id === req.params.id);
  if (!rule) {
    res.status(404).json({ error: 'Pricing rule not found.' });
    return;
  }
  const {
    stationName,
    baseFeeEtb,
    perKgEtb,
    sizeMultipliers,
    expressMultiplier,
    estimatedTransitHoursStandard,
    estimatedTransitHoursExpress,
    active,
  } = req.body || {};

  if (typeof stationName === 'string' && stationName.trim()) rule.stationName = stationName.trim();
  if (Number.isFinite(Number(baseFeeEtb)) && Number(baseFeeEtb) > 0) rule.baseFeeEtb = Math.round(Number(baseFeeEtb));
  if (Number.isFinite(Number(perKgEtb)) && Number(perKgEtb) > 0) rule.perKgEtb = Math.round(Number(perKgEtb));
  if (sizeMultipliers && typeof sizeMultipliers === 'object') {
    rule.sizeMultipliers = {
      Small: Number(sizeMultipliers.Small) > 0 ? Number(sizeMultipliers.Small) : rule.sizeMultipliers.Small,
      Medium: Number(sizeMultipliers.Medium) > 0 ? Number(sizeMultipliers.Medium) : rule.sizeMultipliers.Medium,
      Large: Number(sizeMultipliers.Large) > 0 ? Number(sizeMultipliers.Large) : rule.sizeMultipliers.Large,
      'Extra Large':
        Number(sizeMultipliers['Extra Large']) > 0
          ? Number(sizeMultipliers['Extra Large'])
          : rule.sizeMultipliers['Extra Large'],
    };
  }
  if (Number.isFinite(Number(expressMultiplier)) && Number(expressMultiplier) >= 1) {
    rule.expressMultiplier = Number(expressMultiplier);
  }
  if (Number.isFinite(Number(estimatedTransitHoursStandard)) && Number(estimatedTransitHoursStandard) >= 1) {
    rule.estimatedTransitHoursStandard = Math.round(Number(estimatedTransitHoursStandard));
  }
  if (Number.isFinite(Number(estimatedTransitHoursExpress)) && Number(estimatedTransitHoursExpress) >= 1) {
    rule.estimatedTransitHoursExpress = Math.round(Number(estimatedTransitHoursExpress));
  }
  if (typeof active === 'boolean') rule.active = active;
  rule.updatedAt = new Date().toISOString();
  rule.updatedBy = user.fullName;

  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_PRICING_UPDATED',
    'ParcelPricingRule',
    rule.destinationCity,
    `Base ${rule.baseFeeEtb} ETB, ${rule.perKgEtb} ETB/kg, Express x${rule.expressMultiplier}.`
  );
  saveDb(db);
  res.json({ pricingRule: rule });
}

export function updateParcelComplaint(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const complaint = db.parcelComplaints.find((c) => c.id === req.params.id);
  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  const { status, resolutionNotes } = req.body || {};
  if (!['Open', 'Investigating', 'Resolved'].includes(status)) {
    res.status(400).json({ error: 'Invalid complaint status.' });
    return;
  }
  complaint.status = status;
  if (typeof resolutionNotes === 'string') {
    complaint.resolutionNotes = resolutionNotes.trim();
  }
  complaint.updatedAt = new Date().toISOString();
  appendAudit(
    db,
    { id: user.id, name: user.fullName, role: user.role },
    'PARCEL_COMPLAINT_UPDATED',
    'ParcelComplaint',
    complaint.complaintCode,
    `Status set to ${status}.`
  );
  saveDb(db);
  res.json({ complaint });
}
