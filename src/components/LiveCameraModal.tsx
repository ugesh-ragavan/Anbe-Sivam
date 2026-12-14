import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { ChatImageAttachment } from '../types';

export interface LiveCameraModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (attachment: ChatImageAttachment) => void;
  onCameraActiveChange?: (active: boolean) => void;
}

/**
 * Privacy-First Live "Show Anbu" Camera Viewfinder.
 * - Prominently displays a live "Camera Active" safety indicator whenever the stream is open.
 * - Immediately releases all MediaStream tracks upon capture, close, or unmount.
 * - Never saves any image to Firestore or localStorage — returns an ephemeral in-memory JPEG only.
 */
export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  onClose,
  onCapture,
  onCameraActiveChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const snappingRef = useRef(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    onCameraActiveChange?.(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setCameraReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('Camera is not supported in this browser. You can still upload or paste a photo.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available camera (e.g., laptop webcam)
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        onCameraActiveChange?.(true);

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
          if (!cancelled) {
            setCameraReady(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          setErrorMsg(
            /permission|denied|notallowed/i.test(msg)
              ? 'Camera permission was blocked. Allow camera access in your browser bar, or upload/paste a photo instead.'
              : 'Could not open the camera on this device. Try uploading or pasting a screenshot instead.'
          );
          onCameraActiveChange?.(false);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !cameraReady || snappingRef.current) return;
    snappingRef.current = true;

    const rawW = video.videoWidth || 1280;
    const rawH = video.videoHeight || 720;
    const maxDim = 1280;
    let width = rawW;
    let height = rawH;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      snappingRef.current = false;
      return;
    }

    // Mirror selfie snaps naturally to match preview
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const commaIdx = dataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';

    setShutterFlash(true);
    window.setTimeout(() => {
      setShutterFlash(false);
      snappingRef.current = false;
      stopStream();
      onCapture({
        id: `cam-${Date.now()}`,
        mimeType: 'image/jpeg',
        base64Data,
        previewDataUrl: dataUrl,
        fileName: 'show-anbu-snap.jpg',
      });
      onClose();
    }, 140);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Show Anbu Live Camera"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#0F242C] border border-sanctuary-mist/25 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Live Camera Safety Indicator Bar */}
        <div className="px-4 py-3 bg-[#132C35] border-b border-sanctuary-mist/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                cameraReady ? 'bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.85)]' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-bold text-sanctuary-light truncate">
              {cameraReady ? 'Camera Active · Live View' : 'Starting Camera...'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="p-1.5 rounded-xl text-sanctuary-mist/80 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Video Preview */}
        <div className="relative bg-black aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          {errorMsg ? (
            <div className="p-6 text-center space-y-2 max-w-sm">
              <Camera className="w-8 h-8 text-sanctuary-amber mx-auto opacity-85" />
              <p className="text-xs sm:text-sm text-sanctuary-light/90 leading-relaxed">{errorMsg}</p>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />
          )}

          {/* Subtle shutter flash */}
          {shutterFlash && (
            <div className="absolute inset-0 bg-white/85 pointer-events-none transition-opacity" />
          )}

          {/* On-Preview Ephemeral Privacy Badge */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-center pointer-events-none">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-medium text-sanctuary-light/95">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>Temp memory only · Never saved to DB · Auto-wipes in 3m</span>
            </span>
          </div>
        </div>

        {/* Bottom Shutter & Flip Controls */}
        <div className="px-5 py-4 bg-[#10262E] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
            disabled={Boolean(errorMsg)}
            title="Switch front / rear camera"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-sanctuary-mist/20 px-3.5 py-2.5 text-xs font-semibold text-sanctuary-light transition cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={handleSnap}
            disabled={!cameraReady}
            aria-label="Snap photo for Anbu"
            className="h-14 w-14 rounded-full bg-white hover:bg-sanctuary-dew border-4 border-sanctuary-dew/60 shadow-lg flex items-center justify-center text-sanctuary-deep transition active:scale-95 cursor-pointer disabled:opacity-40"
          >
            <Camera className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="rounded-2xl bg-white/8 hover:bg-white/15 border border-sanctuary-mist/20 px-3.5 py-2.5 text-xs font-semibold text-sanctuary-mist hover:text-white transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
