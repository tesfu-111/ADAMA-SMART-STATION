import jsQR from 'jsqr';

interface BarcodeDetectorLike {
  detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
}

type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

/**
 * Opens the rear camera when available, falling back to any default camera
 * so scanning works reliably on both phones and laptops/desktops.
 */
export async function getCameraStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('CAMERA_UNAVAILABLE');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch {
    return navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
  }
}

/**
 * Continuously decodes QR codes from a live HTMLVideoElement.
 * Uses native BarcodeDetector when available and supported, with a pure-JS
 * jsQR canvas fallback so scanning works on iOS Safari, Firefox, and older browsers.
 */
export function startVideoQrLoop(
  video: HTMLVideoElement,
  onDetect: (rawValue: string) => void,
  isCancelled: () => boolean,
  options?: { intervalMs?: number }
): () => void {
  const intervalMs = options?.intervalMs ?? 140;
  const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;

  let nativeDetector: BarcodeDetectorLike | null = null;
  let nativeFailed = false;
  if (DetectorCtor) {
    try {
      nativeDetector = new DetectorCtor({ formats: ['qr_code'] });
    } catch {
      nativeDetector = null;
    }
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let timerId: number | null = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped || isCancelled()) return;
    timerId = window.setTimeout(tick, intervalMs);
  };

  const decodeWithJsQr = (): string | null => {
    if (!ctx || video.videoWidth <= 0 || video.videoHeight <= 0) return null;
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const result = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth',
    });
    return result?.data?.trim() || null;
  };

  const tick = async () => {
    if (stopped || isCancelled()) return;

    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
      let decoded: string | null = null;

      if (nativeDetector && !nativeFailed) {
        try {
          const found = await nativeDetector.detect(video);
          decoded = found?.[0]?.rawValue?.trim() || null;
        } catch {
          nativeFailed = true;
        }
      }

      if (!decoded) {
        try {
          decoded = decodeWithJsQr();
        } catch {
          // ignore transient canvas frame errors
        }
      }

      if (stopped || isCancelled()) return;

      if (decoded) {
        onDetect(decoded);
      }
    }

    scheduleNext();
  };

  timerId = window.setTimeout(tick, intervalMs);

  return () => {
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };
}
