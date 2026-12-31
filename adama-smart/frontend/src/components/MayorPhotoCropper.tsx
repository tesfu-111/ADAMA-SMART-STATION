import { Check, ImageUp, Trash2, User, ZoomIn } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';

interface MayorPhotoCropperProps {
  token: string;
  currentPhotoUrl?: string;
  currentAltText?: string;
  currentPermissionConfirmed?: boolean;
  onChange: (next: {
    photoUrl?: string;
    photoAlt?: string;
    permissionConfirmed?: boolean;
  }) => void;
}

const MAX_FILE_BYTES = 3 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const CROP_VIEW_PX = 240;
const OUTPUT_PX = 600;

export const MayorPhotoCropper: React.FC<MayorPhotoCropperProps> = ({
  token,
  currentPhotoUrl,
  currentAltText,
  currentPermissionConfirmed,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [altText, setAltText] = useState(currentAltText || '');
  const [permissionConfirmed, setPermissionConfirmed] = useState(
    Boolean(currentPermissionConfirmed)
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setAltText(currentAltText || '');
    setPermissionConfirmed(Boolean(currentPermissionConfirmed));
  }, [currentPhotoUrl, currentAltText, currentPermissionConfirmed]);

  // Clean up object URLs on unmount/replace
  useEffect(() => {
    return () => {
      if (sourceUrl && sourceUrl.startsWith('blob:')) {
        URL.revokeObjectURL(sourceUrl);
      }
    };
  }, [sourceUrl]);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME.includes(file.type.toLowerCase())) {
      setError('Only JPG, PNG, or WebP photos are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Photo is too large. Maximum size is 3 MB.');
      e.target.value = '';
      return;
    }

    if (sourceUrl && sourceUrl.startsWith('blob:')) {
      URL.revokeObjectURL(sourceUrl);
    }
    const objUrl = URL.createObjectURL(file);
    setSourceUrl(objUrl);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize(null);
  }

  function clampOffset(nextX: number, nextY: number, z: number) {
    if (!naturalSize) return { x: 0, y: 0 };
    const baseScale = Math.max(CROP_VIEW_PX / naturalSize.w, CROP_VIEW_PX / naturalSize.h);
    const dispW = naturalSize.w * baseScale * z;
    const dispH = naturalSize.h * baseScale * z;
    const maxX = Math.max(0, (dispW - CROP_VIEW_PX) / 2);
    const maxY = Math.max(0, (dispH - CROP_VIEW_PX) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
  }

  function handlePointerUp() {
    dragStartRef.current = null;
  }

  async function handleCropAndUpload() {
    setError(null);
    setSuccess(null);

    if (!imgRef.current || !naturalSize || !sourceUrl) {
      setError('Select a photo first.');
      return;
    }
    const cleanAlt = altText.trim();
    if (!cleanAlt) {
      setError('Alt text is required before uploading the mayor photo.');
      return;
    }
    if (!permissionConfirmed) {
      setError('Please confirm the station has permission to use this photo.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_PX;
    canvas.height = OUTPUT_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Could not initialize image cropper in this browser.');
      return;
    }

    const baseScale = Math.max(CROP_VIEW_PX / naturalSize.w, CROP_VIEW_PX / naturalSize.h);
    const dispScale = baseScale * zoom;
    const dispW = naturalSize.w * dispScale;
    const dispH = naturalSize.h * dispScale;
    const topLeftX = (CROP_VIEW_PX - dispW) / 2 + offset.x;
    const topLeftY = (CROP_VIEW_PX - dispH) / 2 + offset.y;

    const sx = Math.max(0, -topLeftX / dispScale);
    const sy = Math.max(0, -topLeftY / dispScale);
    const sw = Math.min(naturalSize.w - sx, CROP_VIEW_PX / dispScale);
    const sh = Math.min(naturalSize.h - sy, CROP_VIEW_PX / dispScale);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, OUTPUT_PX, OUTPUT_PX);
    ctx.drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, OUTPUT_PX, OUTPUT_PX);

    // Resize automatically to compressed WebP (fallback JPEG) under 3 MB
    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }

    setUploading(true);
    try {
      const res = await apiRequest<{ url: string; altText: string }>(
        '/api/admin/cities/upload-mayor-photo',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            dataUrl,
            altText: cleanAlt,
            permissionConfirmed: true,
          }),
        }
      );
      onChange({
        photoUrl: res.url,
        photoAlt: res.altText,
        permissionConfirmed: true,
      });
      if (sourceUrl.startsWith('blob:')) {
        URL.revokeObjectURL(sourceUrl);
      }
      setSourceUrl(null);
      setNaturalSize(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccess('Photo cropped, resized, and uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  function handleRemovePhoto() {
    if (sourceUrl && sourceUrl.startsWith('blob:')) {
      URL.revokeObjectURL(sourceUrl);
    }
    setSourceUrl(null);
    setNaturalSize(null);
    setError(null);
    setSuccess(null);
    onChange({
      photoUrl: undefined,
      photoAlt: undefined,
      permissionConfirmed: false,
    });
  }

  const baseScale = naturalSize
    ? Math.max(CROP_VIEW_PX / naturalSize.w, CROP_VIEW_PX / naturalSize.h)
    : 1;
  const dispW = naturalSize ? naturalSize.w * baseScale * zoom : CROP_VIEW_PX;
  const dispH = naturalSize ? naturalSize.h * baseScale * zoom : CROP_VIEW_PX;

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#0F2342]">Mayor Photo Upload & Crop Tool</h4>
          <p className="text-xs text-slate-500">
            JPG, PNG, or WebP · Max 3 MB · Automatically resized to 600×600 portrait.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2342] hover:bg-[#17335E] text-white text-xs font-bold cursor-pointer"
          >
            <ImageUp className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>{currentPhotoUrl ? 'Replace Photo' : 'Choose Photo'}</span>
          </button>
          {(currentPhotoUrl || sourceUrl) && (
            <button
              type="button"
              onClick={handleRemovePhoto}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* Alt text & Permission Confirmation */}
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
          <span>Photo Alt Text (required when photo is uploaded) *</span>
          <input
            value={altText}
            onChange={(e) => {
              setAltText(e.target.value);
              onChange({
                photoUrl: currentPhotoUrl,
                photoAlt: e.target.value,
                permissionConfirmed,
              });
            }}
            placeholder="Portrait of the Mayor of Ambo"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-normal"
          />
        </label>
        <label className="flex items-start gap-2.5 text-xs text-slate-700 sm:col-span-2 cursor-pointer">
          <input
            type="checkbox"
            checked={permissionConfirmed}
            onChange={(e) => {
              setPermissionConfirmed(e.target.checked);
              onChange({
                photoUrl: currentPhotoUrl,
                photoAlt: altText,
                permissionConfirmed: e.target.checked,
              });
            }}
            className="mt-0.5 rounded border-slate-300 text-[#1D6BFF] focus:ring-[#1D6BFF]"
          />
          <span>
            I confirm that the station has official permission to publish and use this photo.
          </span>
        </label>
      </div>

      {/* Interactive Cropper */}
      {sourceUrl && (
        <div className="flex flex-col sm:flex-row items-center gap-5 pt-2 border-t border-slate-200">
          <div className="space-y-2">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative overflow-hidden rounded-2xl border-2 border-[#1D6BFF] bg-slate-900 select-none touch-none cursor-grab active:cursor-grabbing"
              style={{ width: CROP_VIEW_PX, height: CROP_VIEW_PX }}
            >
              <img
                ref={imgRef}
                src={sourceUrl}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const im = e.currentTarget;
                  setNaturalSize({ w: im.naturalWidth, h: im.naturalHeight });
                  setOffset({ x: 0, y: 0 });
                }}
                style={{
                  position: 'absolute',
                  width: dispW,
                  height: dispH,
                  maxWidth: 'none',
                  left: (CROP_VIEW_PX - dispW) / 2 + offset.x,
                  top: (CROP_VIEW_PX - dispH) / 2 + offset.y,
                }}
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <ZoomIn className="w-4 h-4 text-[#1D6BFF] shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const z = Number(e.target.value);
                  setZoom(z);
                  setOffset((cur) => clampOffset(cur.x, cur.y, z));
                }}
                className="flex-1 accent-[#1D6BFF]"
              />
              <span className="font-mono text-[11px] tabular-nums w-9 text-right">
                {zoom.toFixed(1)}×
              </span>
            </div>
          </div>

          <div className="space-y-3 text-xs text-slate-600 max-w-xs">
            <p>Drag the photo inside the square to center the face, adjust zoom, then upload.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleCropAndUpload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading…' : 'Crop & Upload Photo'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sourceUrl.startsWith('blob:')) URL.revokeObjectURL(sourceUrl);
                  setSourceUrl(null);
                  setNaturalSize(null);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Current Saved Preview */}
      {!sourceUrl && (
        <div className="flex items-center gap-4 pt-2 border-t border-slate-200">
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
            {currentPhotoUrl ? (
              <img
                src={currentPhotoUrl}
                alt={altText || 'Current mayor portrait'}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-9 h-9 text-slate-400" aria-hidden="true" />
            )}
          </div>
          <div className="text-xs text-slate-600 space-y-0.5">
            <p className="font-semibold text-[#0F2342]">
              {currentPhotoUrl ? 'Saved portrait preview' : 'No photo attached (neutral placeholder shown publicly)'}
            </p>
            {currentPhotoUrl && <p className="text-slate-500 truncate max-w-sm">Alt: {altText || '—'}</p>}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
      {success && (
        <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          {success}
        </p>
      )}
    </div>
  );
};
