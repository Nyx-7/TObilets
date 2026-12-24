import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ContentBlock } from '../types/exam';

type TableBlock = Extract<ContentBlock, { type: 'table' }>;

interface TableBlockEditorProps {
  block: TableBlock;
  onChange: (next: TableBlock) => void;
}

export const TableBlockEditor: React.FC<TableBlockEditorProps> = ({ block, onChange }) => {
  const headers = block.headers.length > 0 ? block.headers : ['Колонка 1', 'Колонка 2'];
  const colCount = headers.length;
  const rows = block.rows.map((row) =>
    Array.from({ length: colCount }, (_, idx) => row[idx] ?? ''),
  );

  const updateHeader = (colIdx: number, value: string) => {
    const nextHeaders = [...headers];
    nextHeaders[colIdx] = value;
    onChange({ type: 'table', headers: nextHeaders, rows });
  };

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    const nextRows = rows.map((row, r) =>
      r === rowIdx ? row.map((cell, c) => (c === colIdx ? value : cell)) : row,
    );
    onChange({ type: 'table', headers, rows: nextRows });
  };

  const addColumn = () => {
    const nextHeaders = [...headers, `Колонка ${headers.length + 1}`];
    const nextRows = rows.map((row) => [...row, '']);
    onChange({ type: 'table', headers: nextHeaders, rows: nextRows });
  };

  const removeColumn = (colIdx: number) => {
    if (headers.length <= 1) return;
    const nextHeaders = headers.filter((_, idx) => idx !== colIdx);
    const nextRows = rows.map((row) => row.filter((_, idx) => idx !== colIdx));
    onChange({ type: 'table', headers: nextHeaders, rows: nextRows });
  };

  const addRow = () => {
    onChange({
      type: 'table',
      headers,
      rows: [...rows, Array.from({ length: colCount }, () => '')],
    });
  };

  const removeRow = (rowIdx: number) => {
    onChange({
      type: 'table',
      headers,
      rows: rows.filter((_, idx) => idx !== rowIdx),
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="space-scroll w-full overflow-x-auto rounded-lg border border-white/[0.08] bg-[#07070B]/48">
        <table className="w-full min-w-[420px] border-collapse text-left">
          <thead>
            <tr className="border-b border-white/[0.09] bg-white/[0.04]">
              {headers.map((header, colIdx) => (
                <th key={colIdx} className="min-w-[130px] border-r border-white/[0.06] p-1.5 align-top last:border-r-0">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={header}
                      onChange={(e) => updateHeader(colIdx, e.target.value)}
                      placeholder={`Заголовок ${colIdx + 1}`}
                      className="min-h-[34px] w-full rounded bg-transparent px-1.5 text-xs font-semibold text-[#FAFAFA] outline-none focus:bg-white/[0.06]"
                    />
                    {headers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(colIdx)}
                        title="Удалить столбец"
                        aria-label={`Удалить столбец ${colIdx + 1}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#71717A] transition-colors hover:bg-white/[0.08] hover:text-[#F87171]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-10 p-1.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, colIdx) => (
                  <td key={colIdx} className="border-r border-white/[0.06] p-1.5 align-top last:border-r-0">
                    <textarea
                      value={cell}
                      rows={Math.min(4, Math.max(1, cell.split('\n').length))}
                      onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                      placeholder="..."
                      className="w-full resize-y rounded bg-transparent px-1.5 py-1 text-xs leading-relaxed text-[#D4D4D8] outline-none focus:bg-white/[0.06]"
                    />
                  </td>
                ))}
                <td className="w-10 p-1.5 text-center align-top">
                  <button
                    type="button"
                    onClick={() => removeRow(rowIdx)}
                    title="Удалить строку"
                    aria-label={`Удалить строку ${rowIdx + 1}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-[#71717A] transition-colors hover:bg-white/[0.08] hover:text-[#F87171]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Добавить строку</span>
        </button>
        <button
          type="button"
          onClick={addColumn}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Добавить столбец</span>
        </button>
      </div>
    </div>
  );
};
