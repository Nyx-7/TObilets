import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Upload } from 'lucide-react';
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
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sizeInfo, setSizeInfo] = useState<{ before: number; after: number } | null>(null);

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
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  return (
    <div className="space-y-3" onPaste={handlePaste}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        tabIndex={0}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors outline-none focus:border-white/[0.35] ${
          dragging
            ? 'border-[#FAFAFA] bg-white/[0.08]'
            : 'border-white/[0.16] bg-[#07070A]/70 hover:border-white/[0.28]'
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
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.12]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Выбрать файл</span>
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
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070A] px-3 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none focus:border-white/[0.28]"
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
            className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none focus:border-white/[0.28]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
        <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs text-[#E4E4E7]">
          <input
            type="checkbox"
            checked={Boolean(block.invertOnDark)}
            onChange={(e) => onChange({ ...block, invertOnDark: e.target.checked })}
            className="h-4 w-4 rounded accent-[#FAFAFA]"
          />
          <span>Чертёж - белые линии на тёмном</span>
        </label>

        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] text-[#71717A] uppercase">Ширина:</span>
          {(['sm', 'md', 'lg', 'full'] as const).map((w) => {
            const active = (block.maxWidth ?? 'lg') === w;
            return (
              <button
                key={w}
                type="button"
                onClick={() => onChange({ ...block, maxWidth: w })}
                className={`min-h-[30px] rounded border px-2 font-mono text-[11px] uppercase transition-colors ${
                  active
                    ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                    : 'border-white/[0.10] bg-transparent text-[#A1A1AA] hover:border-white/[0.22] hover:text-[#FAFAFA]'
                }`}
              >
                {w}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
