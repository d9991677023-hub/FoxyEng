import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  buildVocabularyExport,
  triggerTextFileDownload,
  type CsvDelimiter,
  type VocabularyExportFilter,
  type VocabularyExportFormat,
} from '@/core/export/vocabularyExport';
import { useAppStore } from '@/store/useAppStore';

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
    <Card className="rounded-2xl">
      <CardPanel className="space-y-3 p-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Экспорт словаря (Anki / CSV)</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Выборка:{' '}
            <strong className="tabular-nums text-foreground">{exportResult.rowCount}</strong>{' '}
            карточек
          </p>
        </div>

        {/* Format */}
        <Tabs
          value={format}
          onValueChange={(value) => {
            if (value === 'anki_tsv' || value === 'csv') setFormat(value);
          }}
        >
          <TabsList className="grid w-full grid-cols-2 rounded-xl p-1">
            <TabsTab value="anki_tsv" className="min-h-11 rounded-lg text-xs font-semibold">
              Anki TSV (.txt)
            </TabsTab>
            <TabsTab value="csv" className="min-h-11 rounded-lg text-xs font-semibold">
              CSV для Excel
            </TabsTab>
          </TabsList>
        </Tabs>

        {/* Filter pills */}
        <div className="flex flex-wrap gap-1.5">
          {FILTER_OPTIONS.map((opt) => (
            <Button
              key={opt.id}
              type="button"
              variant={filter === opt.id ? 'default' : 'secondary'}
              onClick={() => setFilter(opt.id)}
              className={cn(
                'pressable min-h-11 rounded-full px-3.5 text-xs font-semibold',
                filter === opt.id &&
                  'border-foreground bg-foreground text-background hover:bg-foreground/90'
              )}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        {format === 'csv' && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">Разделитель CSV</span>
            <Select
              value={csvDelimiter}
              onValueChange={(value) => {
                if (value === ';' || value === ',') setCsvDelimiter(value);
              }}
            >
              <SelectTrigger className="min-h-11 w-44 rounded-xl bg-background text-xs font-semibold">
                <SelectValue>
                  {csvDelimiter === ';' ? 'Точка с запятой (;)' : 'Запятая (,)'}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value=";">Точка с запятой (;)</SelectItem>
                <SelectItem value=",">Запятая (,)</SelectItem>
              </SelectPopup>
            </Select>
          </div>
        )}

        <Separator />

        {/* Toggles (Base UI Switch) */}
        <div className="divide-y divide-border text-xs">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
            <span className="text-foreground">
              Аудио-теги <code className="text-[11px] text-muted-foreground">[sound:*.mp3]</code>
            </span>
            <Switch checked={includeAudioTags} onCheckedChange={setIncludeAudioTags} />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
            <span className="text-foreground">Добавить карточки грамматических правил</span>
            <Switch checked={includeGrammarCards} onCheckedChange={setIncludeGrammarCards} />
          </label>
        </div>

        {/* Preview first 3 rows */}
        {exportResult.previewRows.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[280px] text-left text-[11px]">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2 font-semibold">Front</th>
                  <th className="px-2.5 py-2 font-semibold">Back</th>
                  <th className="px-2.5 py-2 font-semibold">Tags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {exportResult.previewRows.map((row, idx) => (
                  <tr key={`${row.front}-${idx}`}>
                    <td className="max-w-28 truncate px-2.5 py-2 font-medium text-foreground">
                      {row.front.replace(/<[^>]+>/g, ' ')}
                    </td>
                    <td className="max-w-36 truncate px-2.5 py-2 text-muted-foreground">
                      {row.back.replace(/<[^>]+>/g, ' ')}
                    </td>
                    <td className="max-w-24 truncate px-2.5 py-2 text-muted-foreground">
                      {row.tags}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Button
          size="lg"
          disabled={exportResult.rowCount === 0}
          onClick={handleDownload}
          className="pressable tabular-nums min-h-12 w-full rounded-2xl border-foreground bg-foreground text-sm font-semibold text-background hover:bg-foreground/90"
        >
          <Download className="h-4 w-4" />
          Скачать {format === 'anki_tsv' ? 'Anki TSV' : 'CSV'} ({exportResult.rowCount})
        </Button>
      </CardPanel>
    </Card>
  );
}
