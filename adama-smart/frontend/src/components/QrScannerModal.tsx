import { Camera, CheckCircle2, QrCode, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getCameraStream, startVideoQrLoop } from '../lib/qrScannerHelper';
import type { Ticket } from '../types';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  scheduleId?: string;
  onVerified: (ticket: Ticket, message: string) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  token,
  scheduleId,
  onVerified,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const verifyCodeRef = useRef<(raw: string) => Promise<void>>(async () => {});

  async function verifyCode(raw: string) {
    if (!raw.trim() || verifying) return;
    setVerifying(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ ticket: Ticket; message: string }>('/api/tickets/verify', {
        method: 'POST',
        token,
        body: { ticketCode: raw.trim(), scheduleId },
      });
      setSuccessMsg(res.message);
      setCodeInput('');
      onVerified(res.ticket, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ticket verification failed.');
    } finally {
      setVerifying(false);
    }
  }

  verifyCodeRef.current = verifyCode;

  useEffect(() => {
    if (!open) {
      setCameraActive(false);
      setCameraNotice(null);
      return;
    }
    if (!cameraActive) return;

    let cancelled = false;
    let stopLoop: (() => void) | null = null;
    let handledDetection = false;

    async function attachCamera() {
      setCameraNotice(null);
      setError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraNotice('Camera access is not available in this browser. Enter ticket code or use a USB QR scanner.');
        setCameraActive(false);
        return;
      }
      try {
        const stream = await getCameraStream();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          setCameraNotice('Unable to attach camera preview. Enter ticket code below.');
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        stopLoop = startVideoQrLoop(
          video,
          (raw) => {
            if (handledDetection || cancelled) return;
            handledDetection = true;
            setCodeInput(raw);
            setCameraActive(false);
            void verifyCodeRef.current(raw);
          },
          () => cancelled
        );
      } catch {
        if (!cancelled) {
          setCameraNotice('Camera permission denied or no camera detected. Enter or scan ticket code below.');
          setCameraActive(false);
        }
      }
    }

    void attachCamera();

    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, cameraActive]);

  if (!open) return null;

  function startCameraScan() {
    setCameraNotice(null);
    setError(null);
    setCameraActive(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#065F46]" />
            <h3 className="text-base font-bold text-slate-900">QR Boarding Ticket Scanner</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {cameraActive ? (
            <div className="space-y-2">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video relative">
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              </div>
              <button
                type="button"
                onClick={() => setCameraActive(false)}
                className="w-full min-h-[44px] py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Stop Camera
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startCameraScan}
              className="w-full min-h-[44px] py-3 px-4 border border-dashed border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:border-[#065F46] hover:bg-emerald-50/40 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#065F46]" />
              <span>Enable Camera QR Scanner</span>
            </button>
          )}

          {cameraNotice && <p className="text-xs text-slate-600">{cameraNotice}</p>}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyCode(codeInput);
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ticket Code or QR Payload
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="ADM-TKT-90412 or ADAMA-SMART-STATION|..."
                className="w-full min-h-[44px] px-3 py-2.5 text-base sm:text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || !codeInput.trim()}
              className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              {verifying ? 'Verifying...' : 'Verify & Board Passenger'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
