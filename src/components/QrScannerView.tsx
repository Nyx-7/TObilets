import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Camera, ImagePlus, X } from 'lucide-react';
import { isValidSyncId, normalizeSyncId } from '../utils/progressCodec';

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource | HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

interface QrScannerViewProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (payload: { type: 'sync' | 'code'; value: string }) => void;
}

export function parseScannedQrPayload(raw: string): { type: 'sync' | 'code'; value: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct TO-XXXX-XXXX / TO-XXXX sync ID
  if (isValidSyncId(trimmed)) {
    return { type: 'sync', value: normalizeSyncId(trimmed) };
  }

  // 2. URL containing ?sync= or ?code=
  try {
    const parsed = new URL(trimmed);
    const syncParam = parsed.searchParams.get('sync');
    if (syncParam && isValidSyncId(syncParam)) {
      return { type: 'sync', value: normalizeSyncId(syncParam) };
    }
    const codeParam = parsed.searchParams.get('code');
    if (codeParam && codeParam.trim().length > 4) {
      return { type: 'code', value: codeParam.trim() };
    }
  } catch {
    // Not a full URL - check query-like fragments
    if (trimmed.includes('sync=')) {
      const sp = new URLSearchParams(trimmed.split('?')[1] ?? trimmed);
      const syncParam = sp.get('sync');
      if (syncParam && isValidSyncId(syncParam)) {
        return { type: 'sync', value: normalizeSyncId(syncParam) };
      }
    }
    if (trimmed.includes('code=')) {
      const sp = new URLSearchParams(trimmed.split('?')[1] ?? trimmed);
      const codeParam = sp.get('code');
      if (codeParam && codeParam.trim().length > 4) {
        return { type: 'code', value: codeParam.trim() };
      }
    }
  }

  return null;
}

export const QrScannerView: React.FC<QrScannerViewProps> = ({ isOpen, onClose, onDetected }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const handledRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  const onDetectedRef = useRef(onDetected);
  onCloseRef.current = onClose;
  onDetectedRef.current = onDetected;

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'denied' | 'unsupported'>(
    'starting',
  );
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const finishScan = useCallback(
    (payload: { type: 'sync' | 'code'; value: string }) => {
      if (handledRef.current) return;
      handledRef.current = true;
      stopCamera();
      onDetectedRef.current(payload);
    },
    [stopCamera],
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    handledRef.current = false;
    setScanError(null);
    setManualInput('');
    setCameraState('starting');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraState('unsupported');
      return;
    }

    let cancelled = false;
    let detector: BarcodeDetectorLike | null = null;
    let jsqrFn:
      | ((
          data: Uint8ClampedArray,
          width: number,
          height: number,
          options?: { inversionAttempts?: 'dontInvert' | 'onlyInvert' | 'attemptBoth' },
        ) => { data: string } | null)
      | null = null;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setCameraState('active');

        const win = window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
        };
        if (typeof win.BarcodeDetector === 'function') {
          try {
            detector = new win.BarcodeDetector({ formats: ['qr_code'] });
          } catch {
            detector = null;
          }
        }

        if (!detector) {
          try {
            const mod = await import('jsqr');
            jsqrFn = mod.default;
          } catch {
            jsqrFn = null;
          }
        }

        let lastAttempt = 0;
        const scanFrame = async (now: number) => {
          if (cancelled || handledRef.current) return;
          if (now - lastAttempt >= 180) {
            lastAttempt = now;
            const v = videoRef.current;
            if (v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              try {
                let rawValue: string | null = null;
                if (detector) {
                  const found = await detector.detect(v);
                  rawValue = found[0]?.rawValue ?? null;
                } else if (jsqrFn && canvasRef.current) {
                  const canvas = canvasRef.current;
                  const maxSide = 640;
                  const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
                  const w = Math.max(1, Math.round(v.videoWidth * scale));
                  const h = Math.max(1, Math.round(v.videoHeight * scale));
                  canvas.width = w;
                  canvas.height = h;
                  const ctx = canvas.getContext('2d', { willReadFrequently: true });
                  if (ctx) {
                    ctx.drawImage(v, 0, 0, w, h);
                    const img = ctx.getImageData(0, 0, w, h);
                    const decoded = jsqrFn(img.data, w, h, { inversionAttempts: 'attemptBoth' });
                    rawValue = decoded?.data ?? null;
                  }
                }

                if (rawValue) {
                  const parsed = parseScannedQrPayload(rawValue);
                  if (parsed) {
                    finishScan(parsed);
                    return;
                  }
                  setScanError('QR-код распознан, но не относится к Studium.');
                }
              } catch {
                // Keep scanning smoothly on transient frame errors
              }
            }
          }
          rafRef.current = requestAnimationFrame((ts) => {
            void scanFrame(ts);
          });
        };

        rafRef.current = requestAnimationFrame((ts) => {
          void scanFrame(ts);
        });
      } catch {
        if (!cancelled) {
          setCameraState('denied');
        }
      }
    };

    void start();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [isOpen, stopCamera, finishScan]);

  const handleGalleryUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setScanError(null);

    try {
      const bitmap = await createImageBitmap(file);
      const canvas = canvasRef.current ?? document.createElement('canvas');
      const maxSide = 1200;
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setScanError('Не удалось обработать изображение.');
        return;
      }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { default: jsQR } = await import('jsqr');
      const decoded = jsQR(imgData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded?.data) {
        setScanError('На изображении не удалось найти QR-код.');
        return;
      }
      const parsed = parseScannedQrPayload(decoded.data);
      if (!parsed) {
        setScanError('QR-код не содержит код синхронизации Studium.');
        return;
      }
      finishScan(parsed);
    } catch {
      setScanError('Ошибка при чтении файла из галереи.');
    }
  };

  const handleManualSubmit = () => {
    const parsed = parseScannedQrPayload(manualInput);
    if (!parsed) {
      setScanError('Введите корректный ID вида TO-XXXX-XXXX или ссылку переноса.');
      return;
    }
    finishScan(parsed);
  };

  if (!isOpen) return null;

  const modal = (
    <div
      data-theme-keep-dark="true"
      className="animate-backdrop-in fixed inset-0 z-[60] flex flex-col bg-[#040406]/96 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label="Сканер QR-кода"
    >
      {/* Top bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] px-4">
        <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[#FAFAFA]">
          <Camera className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
          <span>Сканер QR-кода</span>
        </span>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose();
          }}
          aria-label="Закрыть сканер"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.1]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Закрыть</span>
        </button>
      </div>

      {/* Camera viewport / Fallback */}
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden p-5">
        {cameraState === 'active' || cameraState === 'starting' ? (
          <div className="relative w-full max-w-[340px] overflow-hidden rounded-2xl border border-white/[0.14] bg-black aspect-square shadow-2xl">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
            {/* Minimal viewfinder frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="relative h-56 w-56 rounded-xl border border-white/25">
                <span className="absolute -top-0.5 -left-0.5 h-6 w-6 rounded-tl-xl border-t-2 border-l-2 border-[#FAFAFA]" />
                <span className="absolute -top-0.5 -right-0.5 h-6 w-6 rounded-tr-xl border-t-2 border-r-2 border-[#FAFAFA]" />
                <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-2 border-l-2 border-[#FAFAFA]" />
                <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-r-2 border-b-2 border-[#FAFAFA]" />
              </div>
            </div>
            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-[#FAFAFA]" />
              </div>
            )}
          </div>
        ) : (
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.10] bg-white/[0.03] p-5 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#A1A1AA]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#FAFAFA]">
              {cameraState === 'denied'
                ? 'Доступ к камере запрещён'
                : 'Камера не поддерживается в этом браузере'}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Вы можете загрузить скриншот QR-кода из галереи или ввести код синхронизации вручную.
            </p>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {scanError && (
          <p className="mt-4 max-w-sm text-center text-xs text-rose-300" role="alert">
            {scanError}
          </p>
        )}

        <p className="mt-4 max-w-xs text-center text-xs text-[#A1A1AA]">
          Наведите камеру на QR-код синхронизации на экране ПК или другом телефоне.
        </p>

        {/* Gallery upload & manual ID fallback */}
        <div className="mt-5 w-full max-w-sm space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleGalleryUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.12]"
          >
            <ImagePlus className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
            <span>Загрузить скриншот QR из галереи</span>
          </button>

          <div className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Или введите TO-XXXX-XXXX"
              aria-label="Ручной ввод кода синхронизации"
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 font-mono text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
            />
            <button
              type="button"
              disabled={!manualInput.trim()}
              onClick={handleManualSubmit}
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] disabled:opacity-40"
            >
              OK
            </button>
          </div>
        </div>
      </div>

      <div className="h-[env(safe-area-inset-bottom,0px)]" />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
};
