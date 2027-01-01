import { AlertTriangle, CheckCircle2, Clock, Navigation, ShieldAlert, XCircle } from 'lucide-react';
import React from 'react';

interface StatusTextProps {
  status: string;
  label?: string;
}

export const StatusText: React.FC<StatusTextProps> = ({ status, label }) => {
  const text = label || status;

  if (
    status === 'Boarding' ||
    status === 'Verified' ||
    status === 'Confirmed' ||
    status === 'Active' ||
    status === 'Available' ||
    status === 'Resolved' ||
    status === 'Returned' ||
    status === 'Inside Station' ||
    status === 'INSIDE STATION' ||
    status === 'Matched' ||
    status === 'Entry'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{text}</span>
      </span>
    );
  }

  if (
    status === 'In Transit' ||
    status === 'Departed' ||
    status === 'DEPARTED' ||
    status === 'In Service' ||
    status === 'Response in Progress' ||
    status === 'Acknowledged by Police'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 whitespace-nowrap shrink-0">
        <Navigation className="w-3.5 h-3.5 shrink-0" />
        <span>{text}</span>
      </span>
    );
  }

  if (
    status === 'Delayed' ||
    status === 'Pending' ||
    status === 'Assigned' ||
    status === 'Under Review' ||
    status === 'Matching' ||
    status === 'Investigating' ||
    status === 'Almost Full' ||
    status === 'Waiting to Enter'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{text}</span>
      </span>
    );
  }

  if (status === 'Alert Sent' || status === 'SOS Submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>{text}</span>
      </span>
    );
  }

  if (
    status === 'Cancelled' ||
    status === 'Rejected' ||
    status === 'Suspended' ||
    status === 'Maintenance' ||
    status === 'False Alarm / Cancelled' ||
    status === 'Mismatch' ||
    status === 'Full' ||
    status === 'Not in Service' ||
    status.startsWith('Rejected') ||
    status.startsWith('Blocked')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{text}</span>
      </span>
    );
  }

  if (status === 'Outside Station' || status === 'Exit' || status === 'Exited') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
        <span>{text}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-slate-500" />
      <span>{text}</span>
    </span>
  );
};
