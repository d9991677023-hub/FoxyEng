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
      '80 частотных неправильных глаголов по фонетическим паттернам A-A-A, A-B-B, A-B-C, i-a-u и A-B-A.',
    topicsPreview: ['80 частотных глаголов', 'Паттерны A-A-A / A-B-B / A-B-C / i-a-u'],
    load: () => import('./packs/irregular-verbs-core.json'),
  },
  {
    packId: 'past-narrative-a2-b1',
    title: 'Рассказ о прошлом',
    level: 'A2-B1',
    description:
      'Фоновые действия и внезапные события (Past Continuous vs Past Simple), прошлые привычки и состояния (used to / didn’t use to).',
    topicsPreview: ['Past Continuous vs Past Simple', 'used to / didn’t use to'],
    prerequisites: ['core-tenses-a2'],
    load: () => import('./packs/past-narrative-a2-b1.json'),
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
    packId: 'b1-gerund-infinitive-prepositions',
    title: 'Герундий, инфинитив и предлоги',
    level: 'B1',
    description:
      'Выбор V-ing vs to V1 (suggest, avoid, manage, stop/remember), предлоги времени (at/on/in, during vs while) и зависимые предлоги.',
    topicsPreview: ['Gerund vs Infinitive', 'during/while & depend on / good at'],
    prerequisites: ['core-tenses-a2'],
    load: () => import('./packs/b1-gerund-infinitive-prepositions.json'),
  },
  {
    packId: 'b1-b2-relative-linking',
    title: 'Сложные предложения и связки',
    level: 'B1-B2',
    description:
      'Придаточные определительные (who/which/that/whose/where, Defining vs Non-defining) и связки контраста/цели (although vs despite, so that).',
    topicsPreview: ['Relative Clauses (Defining/Non-defining)', 'although vs despite & in order to'],
    prerequisites: ['b1-modals-articles', 'b1-gerund-infinitive-prepositions'],
    load: () => import('./packs/b1-b2-relative-linking.json'),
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
  {
    packId: 'b2-hypotheticals-wishes',
    title: 'Нереальное прошлое и сожаления',
    level: 'B2',
    description:
      'Альтернативное прошлое и его влияние на настоящее (Third & Mixed Conditionals), сожаления и пожелания через I wish / If only.',
    topicsPreview: ['Third & Mixed Conditionals', 'I wish / If only (настоящее и прошлое)'],
    prerequisites: ['b1-conditionals-passive', 'b2-perfect-reported'],
    load: () => import('./packs/b2-hypotheticals-wishes.json'),
  },
];

export const DEFAULT_PACK_IDS: readonly string[] = ['core-tenses-a2', 'irregular-verbs-core'];

export function getPackRegistryEntry(packId: string): PackRegistryEntry | undefined {
  return PACK_REGISTRY.find((entry) => entry.packId === packId);
}
