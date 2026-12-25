import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  buildVocabularyExport,
  triggerTextFileDownload,
  type CsvDelimiter,
  type VocabularyExportFilter,
  type VocabularyExportFormat,
} from '../../core/export/vocabularyExport';
import { useAppStore } from '../../store/useAppStore';

const FILTER_OPTIONS: ReadonlyArray<{ id: VocabularyExportFilter; label: string }> = [
  { id: 'all', label: 'Все слова' },
  { id: 'studied', label: 'Изучаемые' },
  { id: 'difficult', label: 'Сложные' },
  { id: 'irregular_verbs', label: 'Неправ. глаголы' },
];

export function VocabularyExportSection() {
  const packs = useAppStore((s) => s.catalog.packs);
  const cards = useAppStore((s) => s.cards);

  const [format, setFormat] = useState<VocabularyExportFormat>('anki_tsv');
  const [filter, setFilter] = useState<VocabularyExportFilter>('all');
  const [csvDelimiter, setCsvDelimiter] = useState<CsvDelimiter>(';');
  const [includeAudioTags, setIncludeAudioTags] = useState(true);
  const [includeGrammarCards, setIncludeGrammarCards] = useState(false);

  const exportResult = useMemo(
    () =>
      buildVocabularyExport(packs, cards, {
        format,
        filter,
        csvDelimiter,
        includeAudioTags,
        includeGrammarCards,
      }),
    [packs, cards, format, filter, csvDelimiter, includeAudioTags, includeGrammarCards]
  );

  const handleDownload = () => {
    triggerTextFileDownload(exportResult.content, exportResult.filename, exportResult.mimeType);
  };

  return (
    <section className="surface-card space-y-3 rounded-2xl p-4">
      <div>
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Экспорт словаря (Anki / CSV)
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Выборка:{' '}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {exportResult.rowCount}
          </strong>{' '}
          карточек
        </p>
      </div>

      {/* Format */}
      <div className="surface-subtle grid grid-cols-2 gap-1 rounded-xl p-1">
        {([
          { id: 'anki_tsv', label: 'Anki TSV (.txt)' },
          { id: 'csv', label: 'CSV для Excel' },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFormat(item.id)}
            className={`pressable min-h-11 rounded-lg text-xs font-semibold ${
              format === item.id
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`pressable min-h-11 rounded-full px-3.5 text-xs font-semibold ${
              filter === opt.id
                ? 'bg-[var(--text-primary)] text-[var(--surface-card)]'
                : 'surface-subtle text-[var(--text-secondary)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {format === 'csv' && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">Разделитель CSV</span>
          <div className="flex gap-1.5">
            {([
              { id: ';', label: 'Точка с запятой (;)' },
              { id: ',', label: 'Запятая (,)' },
            ] as const).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setCsvDelimiter(d.id)}
                className={`pressable min-h-11 rounded-xl px-2.5 text-[11px] font-semibold ${
                  csvDelimiter === d.id
                    ? 'bg-[var(--text-primary)] text-[var(--surface-card)]'
                    : 'surface-subtle text-[var(--text-secondary)]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Toggles */}
      <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] text-xs">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
          <span className="text-[var(--text-primary)]">
            Аудио-теги <code className="text-[11px] text-[var(--text-muted)]">[sound:*.mp3]</code>
          </span>
          <input
            type="checkbox"
            checked={includeAudioTags}
            onChange={(e) => setIncludeAudioTags(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[var(--accent)]"
          />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
          <span className="text-[var(--text-primary)]">Добавить карточки грамматических правил</span>
          <input
            type="checkbox"
            checked={includeGrammarCards}
            onChange={(e) => setIncludeGrammarCards(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[var(--accent)]"
          />
        </label>
      </div>

      {/* Preview first 3 rows */}
      {exportResult.previewRows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full min-w-[280px] text-left text-[11px]">
            <thead className="surface-subtle text-[var(--text-muted)]">
              <tr>
                <th className="px-2.5 py-2 font-semibold">Front</th>
                <th className="px-2.5 py-2 font-semibold">Back</th>
                <th className="px-2.5 py-2 font-semibold">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {exportResult.previewRows.map((row, idx) => (
                <tr key={`${row.front}-${idx}`}>
                  <td className="max-w-28 truncate px-2.5 py-2 font-medium text-[var(--text-primary)]">
                    {row.front.replace(/<[^>]+>/g, ' ')}
                  </td>
                  <td className="max-w-36 truncate px-2.5 py-2 text-[var(--text-secondary)]">
                    {row.back.replace(/<[^>]+>/g, ' ')}
                  </td>
                  <td className="max-w-24 truncate px-2.5 py-2 text-[var(--text-muted)]">
                    {row.tags}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button
        type="button"
        disabled={exportResult.rowCount === 0}
        onClick={handleDownload}
        className="pressable tabular-nums flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--text-primary)] px-3 text-sm font-semibold text-[var(--surface-card)] disabled:opacity-40"
      >
        <Download className="h-4 w-4" />
        Скачать {format === 'anki_tsv' ? 'Anki TSV' : 'CSV'} ({exportResult.rowCount})
      </button>
    </section>
  );
}
