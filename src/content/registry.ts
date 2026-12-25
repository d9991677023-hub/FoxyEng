import type { PackLevel } from './schemas';

export interface PackRegistryEntry {
  packId: string;
  title: string;
  level: PackLevel;
  description: string;
  topicsPreview: string[];
  load: () => Promise<{ default: unknown }>;
}

/**
 * Легковесный реестр контент-паков с ленивой динамической загрузкой.
 * Каждый JSON-пак выделяется Vite в отдельный чанк и кэшируется Workbox для офлайна.
 */
export const PACK_REGISTRY: readonly PackRegistryEntry[] = [
  {
    packId: 'core-tenses-a2',
    title: 'Контраст времён',
    level: 'A2',
    description:
      'Базовые пары времён: результат vs факт прошлого и привычка vs действие прямо сейчас.',
    topicsPreview: ['Past Simple vs Present Perfect', 'Present Simple vs Present Continuous'],
    load: () => import('./packs/core-tenses-a2.json'),
  },
  {
    packId: 'future-forms-a2-b1',
    title: 'Future Forms',
    level: 'A2-B1',
    description:
      'Выбор будущего времени: спонтанные решения, обещания, намерения и фиксированные договорённости.',
    topicsPreview: ['will vs be going to', 'Present Continuous vs be going to'],
    load: () => import('./packs/future-forms-a2-b1.json'),
  },
  {
    packId: 'b1-conditionals-passive',
    title: 'Условия и Пассив',
    level: 'B1',
    description:
      'Реальные vs гипотетические условия (First/Second Conditional) и страдательный залог в Present/Past.',
    topicsPreview: ['First vs Second Conditional', 'Active vs Passive (Present/Past)'],
    load: () => import('./packs/b1-conditionals-passive.json'),
  },
  {
    packId: 'irregular-verbs-core',
    title: 'Неправильные глаголы',
    level: 'A2-B1',
    description:
      '40 частотных неправильных глаголов по фонетическим паттернам A-A-A, A-B-B, A-B-C и i-a-u.',
    topicsPreview: ['40 частотных глаголов', 'Паттерны A-A-A / A-B-B / A-B-C / i-a-u'],
    load: () => import('./packs/irregular-verbs-core.json'),
  },
];

export const DEFAULT_PACK_IDS: readonly string[] = ['core-tenses-a2', 'irregular-verbs-core'];

export function getPackRegistryEntry(packId: string): PackRegistryEntry | undefined {
  return PACK_REGISTRY.find((entry) => entry.packId === packId);
}
