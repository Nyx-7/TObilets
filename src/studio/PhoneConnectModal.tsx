import React, { useEffect, useState } from 'react';
import { Check, Copy, Network, Smartphone, X } from 'lucide-react';
import type { StudioLanInterface } from './studioApi';

interface PhoneConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  qrUrl: string | null;
  lanUrls: string[];
  lanInterfaces?: StudioLanInterface[];
}

export const PhoneConnectModal: React.FC<PhoneConnectModalProps> = ({
  isOpen,
  onClose,
  qrUrl,
  lanUrls,
  lanInterfaces = [],
}) => {
  const [selectedAddress, setSelectedAddress] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (lanInterfaces.length > 0) {
      setSelectedAddress((prev) =>
        lanInterfaces.some((i) => i.address === prev) ? prev : lanInterfaces[0].address,
      );
    } else {
      setSelectedAddress('');
    }
  }, [isOpen, lanInterfaces]);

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

  const activeInterface =
    lanInterfaces.find((i) => i.address === selectedAddress) ?? lanInterfaces[0] ?? null;
  const activeQrUrl = activeInterface?.qrUrl ?? qrUrl;
  const displayAddress = activeInterface?.url ?? lanUrls[0] ?? qrUrl ?? '';

  useEffect(() => {
    if (!isOpen || !activeQrUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(activeQrUrl, {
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
  }, [isOpen, activeQrUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!activeQrUrl) return;
    try {
      await navigator.clipboard.writeText(activeQrUrl);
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
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-surface-in w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-all duration-150 hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-center">
          {lanInterfaces.length > 1 && (
            <div className="space-y-1.5 text-left">
              <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                <Network className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Сетевой интерфейс</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lanInterfaces.map((iface) => {
                  const active = activeInterface?.address === iface.address;
                  return (
                    <button
                      key={iface.address}
                      type="button"
                      onClick={() => setSelectedAddress(iface.address)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                          : 'border-white/[0.12] bg-white/[0.04] text-[#D4D4D8] hover:border-white/[0.24] hover:text-[#FAFAFA]'
                      }`}
                    >
                      <span>
                        {iface.name} · {iface.address}
                      </span>
                      {iface.isVirtual && (
                        <span
                          className={`rounded px-1 text-[9px] uppercase ${
                            active ? 'bg-black/15 text-[#09090B]' : 'bg-white/[0.08] text-[#A1A1AA]'
                          }`}
                        >
                          вирт.
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {qrDataUrl ? (
            <div
              data-theme-keep-light="true"
              className="mx-auto inline-flex rounded-2xl border border-white/[0.14] bg-[#FAFAFA] p-3"
            >
              <img
                src={qrDataUrl}
                alt="QR-код для входа в Студию с телефона"
                className="h-52 w-52"
              />
            </div>
          ) : (
            <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-2xl border border-white/[0.10] bg-white/[0.03] px-4 text-xs text-[#A1A1AA]">
              {activeQrUrl ? 'Генерация QR-кода...' : 'Локальный адрес сети недоступен'}
            </div>
          )}

          {displayAddress && (
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#07070B]/55 px-3 py-2 text-left">
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#D4D4D8]">
                {displayAddress}
              </code>
              {activeQrUrl && (
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Копировать ссылку с токеном"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.12] active:scale-[0.97]"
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
