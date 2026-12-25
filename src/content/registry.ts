import type { PackLevel } from './schemas';

export interface PackRegistryEntry {
  packId: string;
  title: string;
  level: PackLevel;
  description: string;
  topicsPreview: string[];
  prerequisites?: string[];
  load: () => Promise<{ default: unknown }>;
}

/**
 * Легковесный реестр контент-паков с ленивой динамической загрузкой (A2 → B1 → B2).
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
    prerequisites: ['core-tenses-a2'],
    load: () => import('./packs/future-forms-a2-b1.json'),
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
  {
    packId: 'b1-conditionals-passive',
    title: 'Условия и Пассив',
    level: 'B1',
    description:
      'Реальные vs гипотетические условия (First/Second Conditional) и страдательный залог в Present/Past.',
    topicsPreview: ['First vs Second Conditional', 'Active vs Passive (Present/Past)'],
    prerequisites: ['core-tenses-a2', 'future-forms-a2-b1'],
    load: () => import('./packs/b1-conditionals-passive.json'),
  },
  {
    packId: 'b1-modals-articles',
    title: 'Модальные глаголы и артикли',
    level: 'B1',
    description:
      "Обязанность, запрет и догадки (must / have to / mustn't / don't have to), артикли и квантификаторы.",
    topicsPreview: ["mustn't vs don't have to", 'a/an/the/Ø & few/little'],
    prerequisites: ['core-tenses-a2'],
    load: () => import('./packs/b1-modals-articles.json'),
  },
  {
    packId: 'b2-perfect-reported',
    title: 'Perfect Continuous и косвенная речь',
    level: 'B2',
    description:
      'Результат vs длительность (Present Perfect Simple/Continuous, Past Perfect), backshift и косвенные вопросы.',
    topicsPreview: ['Perfect Simple vs Continuous & Past Perfect', 'Reported speech & indirect questions'],
    prerequisites: ['core-tenses-a2', 'b1-modals-articles'],
    load: () => import('./packs/b2-perfect-reported.json'),
  },
];

export const DEFAULT_PACK_IDS: readonly string[] = ['core-tenses-a2', 'irregular-verbs-core'];

export function getPackRegistryEntry(packId: string): PackRegistryEntry | undefined {
  return PACK_REGISTRY.find((entry) => entry.packId === packId);
}
