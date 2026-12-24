import React, { useEffect, useState } from 'react';
import { Check, Copy, Smartphone, X } from 'lucide-react';

interface PhoneConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  qrUrl: string | null;
  lanUrls: string[];
}

export const PhoneConnectModal: React.FC<PhoneConnectModalProps> = ({
  isOpen,
  onClose,
  qrUrl,
  lanUrls,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !qrUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(qrUrl, {
          width: 240,
          margin: 2,
          color: {
            dark: '#09090B',
            light: '#FAFAFA',
          },
          errorCorrectionLevel: 'M',
        }),
      )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, qrUrl]);

  if (!isOpen) return null;

  const displayAddress = lanUrls[0] ?? qrUrl ?? '';

  const handleCopy = async () => {
    if (!qrUrl) return;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Подключить телефон по QR"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B0B0F]/96 shadow-[0_24px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
              Подключить телефон (QR)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно QR"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-center">
          {qrDataUrl ? (
            <div className="mx-auto inline-flex rounded-2xl border border-white/[0.14] bg-[#FAFAFA] p-3">
              <img
                src={qrDataUrl}
                alt="QR-код для входа в Студию с телефона"
                className="h-52 w-52"
              />
            </div>
          ) : (
            <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-2xl border border-white/[0.10] bg-white/[0.03] px-4 text-xs text-[#A1A1AA]">
              {qrUrl ? 'Генерация QR-кода...' : 'Локальный адрес сети недоступен'}
            </div>
          )}

          {displayAddress && (
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#07070A] px-3 py-2 text-left">
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#D4D4D8]">
                {displayAddress}
              </code>
              {qrUrl && (
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Копировать ссылку с токеном"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.12]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                      <span>Скопировано</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Копия</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          <ol className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-left text-xs leading-relaxed text-[#D4D4D8]">
            <li>1. Убедитесь, что телефон в том же Wi-Fi (или Tailscale).</li>
            <li>2. Отсканируйте QR камерой телефона - откроется защищённая сессия Студии.</li>
          </ol>

          <p className="text-[11px] leading-relaxed text-[#71717A]">
            Токен одноразовый на время работы dev-сервера и передаётся в защищённую HttpOnly cookie.
          </p>
        </div>
      </div>
    </div>
  );
};
