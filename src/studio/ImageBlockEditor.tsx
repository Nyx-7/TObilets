import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Image as ImageIcon,
  Loader2,
  PanelLeft,
  PanelRight,
  Square,
  Upload,
} from 'lucide-react';
import type { ContentBlock } from '../types/exam';
import { studioApi } from './studioApi';

type ImageBlock = Extract<ContentBlock, { type: 'image' }>;

interface ImageBlockEditorProps {
  disciplineId: string;
  block: ImageBlock;
  onChange: (next: ImageBlock) => void;
}

const MAX_IMAGE_WIDTH = 1600;
const WEBP_QUALITY = 0.84;

function clampPercent(val: number): number {
  return Math.max(30, Math.min(100, Math.round(val)));
}

function defaultWidthPercent(block: ImageBlock): number {
  if (typeof block.widthPercent === 'number' && Number.isFinite(block.widthPercent)) {
    return clampPercent(block.widthPercent);
  }
  if (block.layout === 'float-left' || block.layout === 'float-right') return 45;
  switch (block.maxWidth) {
    case 'sm':
      return 45;
    case 'md':
      return 65;
    case 'full':
      return 100;
    default:
      return 85;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function buildSafeFilename(originalName: string, forceWebp: boolean): string {
  const baseRaw = originalName.replace(/\.[^.]+$/, '');
  const slug = baseRaw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const stamp = Date.now().toString(36).slice(-5);
  const extMatch = /\.([a-z0-9]+)$/i.exec(originalName);
  const origExt = extMatch ? extMatch[1].toLowerCase() : 'png';
  const ext = forceWebp ? 'webp' : origExt === 'svg' ? 'svg' : 'webp';
  return `${slug || 'img'}-${stamp}.${ext}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(blob);
  });
}

async function compressToWebp(file: File): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    return {
      blob: file,
      filename: buildSafeFilename(file.name, false),
      mimeType: 'image/svg+xml',
    };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = bitmap.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / bitmap.width : 1;
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Браузер не поддерживает Canvas 2D для сжатия.');
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY),
    );
    if (!webpBlob) {
      throw new Error('Не удалось конвертировать изображение в WebP.');
    }
    return {
      blob: webpBlob,
      filename: buildSafeFilename(file.name || 'clipboard.png', true),
      mimeType: 'image/webp',
    };
  } finally {
    bitmap.close();
  }
}

export const ImageBlockEditor: React.FC<ImageBlockEditorProps> = ({
  disciplineId,
  block,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sizeInfo, setSizeInfo] = useState<{ before: number; after: number } | null>(null);

  const widthPercent = defaultWidthPercent(block);
  const align = block.align ?? 'center';
  const layout = block.layout ?? 'block';

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const beforeSize = file.size;
      const prepared = await compressToWebp(file);
      const base64 = await blobToBase64(prepared.blob);
      const res = await studioApi.uploadImage(disciplineId, {
        filename: prepared.filename,
        mimeType: prepared.mimeType,
        base64,
      });
      setSizeInfo({ before: beforeSize, after: res.sizeBytes });
      onChange({
        ...block,
        src: res.src,
        alt: block.alt || file.name.replace(/\.[^.]+$/, ''),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки изображения.');
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        void handleFile(item.getAsFile());
        return;
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const startResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const stageWidth = stageEl.getBoundingClientRect().width;
    if (stageWidth <= 0) return;

    const startX = e.clientX;
    const startPct = widthPercent;
    const isCentered = layout === 'block' && align === 'center';
    const isRightAligned = layout === 'float-right' || (layout === 'block' && align === 'right');

    setResizing(true);
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const factor = isCentered ? 2 : isRightAligned ? -1 : 1;
      const nextPct = clampPercent(startPct + (dx * factor * 100) / stageWidth);
      onChange({ ...block, widthPercent: nextPct });
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const stageAlignClass =
    layout === 'float-left'
      ? 'mr-auto ml-0'
      : layout === 'float-right'
        ? 'ml-auto mr-0'
        : align === 'left'
          ? 'mr-auto ml-0'
          : align === 'right'
            ? 'ml-auto mr-0'
            : 'mx-auto';

  return (
    <div className="space-y-3" onPaste={handlePaste}>
      {/* Drop / paste upload area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingFile(true);
        }}
        onDragLeave={() => setDraggingFile(false)}
        onDrop={handleDrop}
        tabIndex={0}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-center transition-colors outline-none focus:border-white/[0.35] ${
          draggingFile
            ? 'border-[#FAFAFA] bg-white/[0.08]'
            : 'border-white/[0.16] bg-[#07070B]/48 hover:border-white/[0.28]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/webp,image/png,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            void handleFile(file);
            e.target.value = '';
          }}
        />

        {uploading ? (
          <div className="flex items-center gap-2 text-xs text-[#E4E4E7]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Сжатие и загрузка...</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs text-[#D4D4D8]">
              <ImageIcon className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
              <span>Перетащите картинку сюда или нажмите Ctrl+V</span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.12]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{block.src ? 'Заменить файл' : 'Выбрать файл'}</span>
            </button>
            <p className="text-[11px] text-[#71717A]">
              Автосжатие в WebP (до 1600px, q=0.84). SVG сохраняется без пережатия.
            </p>
          </>
        )}

        {sizeInfo && (
          <p className="font-mono text-[11px] text-[#34D399]">
            Размер: {formatBytes(sizeInfo.before)} -&gt; {formatBytes(sizeInfo.after)}
          </p>
        )}

        {error && <p className="text-xs text-[#F87171]">{error}</p>}
      </div>

      {/* Interactive drag-to-resize preview stage */}
      {block.src && (
        <div
          ref={stageRef}
          className="rounded-xl border border-white/[0.10] bg-[#07070B]/50 p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
              Потяните правый край для масштаба
            </span>
            <span className="font-mono text-xs font-semibold text-[#FAFAFA] tabular-nums">
              {widthPercent}%
            </span>
          </div>

          <div className="relative w-full">
            <div
              style={{ width: `${widthPercent}%` }}
              className={`group relative overflow-visible rounded-lg border p-1.5 transition-colors ${stageAlignClass} ${
                resizing ? 'border-[#FAFAFA]' : 'border-white/[0.16] hover:border-white/[0.35]'
              } ${block.invertOnDark ? 'bg-[#0B0B10]' : 'bg-[#FAFAFA]'}`}
            >
              <img
                src={block.src}
                alt={block.alt || 'Превью'}
                draggable={false}
                className={`block h-auto max-h-60 w-full select-none object-contain ${
                  block.invertOnDark ? 'diagram-invert-dark' : 'rounded'
                }`}
              />
              {/* Right drag handle */}
              <button
                type="button"
                onPointerDown={startResize}
                aria-label="Изменить ширину изображения"
                title="Потяните для изменения ширины"
                className="absolute top-1/2 -right-2.5 flex h-12 w-3.5 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border border-white/[0.35] bg-[#09090B] shadow-md hover:bg-[#FAFAFA]"
              >
                <span className="h-5 w-0.5 rounded bg-white/70" aria-hidden="true" />
              </button>
              {/* Bottom-right corner hint */}
              <button
                type="button"
                onPointerDown={startResize}
                aria-label="Потянуть угол для изменения масштаба"
                title="Потяните для изменения ширины"
                className="absolute -right-2 -bottom-2 h-4 w-4 cursor-ew-resize touch-none rounded-sm border border-white/[0.45] bg-[#09090B] hover:bg-[#FAFAFA]"
              />
            </div>
          </div>

          {/* Slider + quick presets */}
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <input
              type="range"
              min={30}
              max={100}
              step={5}
              value={widthPercent}
              onChange={(e) =>
                onChange({ ...block, widthPercent: clampPercent(Number(e.target.value)) })
              }
              aria-label="Ширина изображения в процентах"
              className="h-1.5 min-w-[120px] flex-1 cursor-pointer accent-[#FAFAFA]"
            />
            <div className="flex gap-1">
              {[40, 60, 80, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onChange({ ...block, widthPercent: pct })}
                  className={`min-h-[28px] rounded border px-2 font-mono text-[10px] tabular-nums transition-colors ${
                    widthPercent === pct
                      ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                      : 'border-white/[0.12] bg-white/[0.03] text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Positioning & layout controls */}
      <div className="grid grid-cols-1 gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Режим размещения
          </span>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['block', 'Блоком', <Square className="h-3 w-3" aria-hidden="true" />],
                ['float-left', 'Слева+текст', <PanelLeft className="h-3 w-3" aria-hidden="true" />],
                ['float-right', 'Справа+текст', <PanelRight className="h-3 w-3" aria-hidden="true" />],
              ] as const
            ).map(([val, label, icon]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  onChange({
                    ...block,
                    layout: val,
                    ...(val !== 'block' && !block.widthPercent ? { widthPercent: 45 } : {}),
                  })
                }
                className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-medium transition-colors ${
                  layout === val
                    ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                    : 'border-white/[0.10] bg-[#07070B]/55 text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {icon}
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Выравнивание {layout !== 'block' ? '(в режиме блока)' : ''}
          </span>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['left', 'Слева', <AlignLeft className="h-3 w-3" aria-hidden="true" />],
                ['center', 'Центр', <AlignCenter className="h-3 w-3" aria-hidden="true" />],
                ['right', 'Справа', <AlignRight className="h-3 w-3" aria-hidden="true" />],
              ] as const
            ).map(([val, label, icon]) => (
              <button
                key={val}
                type="button"
                disabled={layout !== 'block'}
                onClick={() => onChange({ ...block, align: val })}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-medium transition-colors disabled:opacity-35 ${
                  align === val
                    ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                    : 'border-white/[0.10] bg-[#07070B]/55 text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Src / Alt / Caption */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Путь к файлу (src)
          </label>
          <input
            type="text"
            value={block.src}
            onChange={(e) => onChange({ ...block, src: e.target.value })}
            placeholder={`/images/${disciplineId}/schema.webp`}
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
          />
        </div>

        <div className="space-y-1">
          <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Alt (описание)
          </label>
          <input
            type="text"
            value={block.alt}
            onChange={(e) => onChange({ ...block, alt: e.target.value })}
            placeholder="Электрическая схема"
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
          />
        </div>

        <div className="space-y-1">
          <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Подпись
          </label>
          <input
            type="text"
            value={block.caption ?? ''}
            onChange={(e) =>
              onChange({
                ...block,
                ...(e.target.value ? { caption: e.target.value } : { caption: undefined }),
              })
            }
            placeholder="Рис. 1 - Схема подключения"
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
          />
        </div>
      </div>

      <label className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs text-[#E4E4E7]">
        <input
          type="checkbox"
          checked={Boolean(block.invertOnDark)}
          onChange={(e) => onChange({ ...block, invertOnDark: e.target.checked })}
          className="h-4 w-4 rounded accent-[#FAFAFA]"
        />
        <span>Чертёж - белые линии на тёмном</span>
      </label>
    </div>
  );
};
