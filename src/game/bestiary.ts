import { EnemyKind } from './types';

export interface BestiaryEntryDef {
  kind: EnemyKind;
  name: string;
  habitat: string;
  description: string;
  loreRequiredDefeats: number;
  lore: string;
  spriteKey: string;
}

export interface BestiaryRecord {
  encountered: boolean;
  defeated: number;
}

export type BestiaryStore = Record<EnemyKind, BestiaryRecord>;

export interface BestiaryEvent {
  type: 'encounter' | 'defeat';
  kind: EnemyKind;
}

const STORAGE_KEY = 'cavaleiro_abismo_bestiario_v1';

export const BESTIARY_ENTRIES: BestiaryEntryDef[] = [
  {
    kind: 'crawlid',
    name: 'Rastejador',
    habitat: 'Onda 1–2 · Solo e Plataformas',
    description:
      'Criatura blindada que patrulha as lajes da câmara. Evita fossos de espinhos por instinto.',
    loreRequiredDefeats: 5,
    lore: 'Antigos coletores de fungos das Encruzilhadas Esquecidas. Mesmo após a queda da mente pela névoa alaranjada, sua carapaça calcificada ainda memoriza as rotas seguras entre os espinhos.',
    spriteKey: 'crawlid_1',
  },
  {
    kind: 'vengefly',
    name: 'Mosca Vingativa',
    habitat: 'Onda 1–2 · Aéreo',
    description:
      'Predador alado que persegue invasores pelo ar. Ideal para treinar ataques para cima ou Pogo.',
    loreRequiredDefeats: 4,
    lore: 'Nascidas nos nichos úmidos próximos às lanternas de Vagalumes. Quando sentem o cheiro de Alma fresca, enxameiam sem recuar até que suas mandíbulas se quebrem.',
    spriteKey: 'vengefly_1',
  },
  {
    kind: 'aspid',
    name: 'Áspide Caçador',
    habitat: 'Onda 2 · Aéreo à Distância',
    description:
      'Mantém altitude elevada e dispara rajadas triplas de infecção brilhante pela arena.',
    loreRequiredDefeats: 4,
    lore: 'Seu abdômen translúcido fermenta esporos incandescentes sob pressão. Caçadores veteranos contam que suas glândulas continuam brilhando horas após a carapaça esfriar.',
    spriteKey: 'aspid_1',
  },
  {
    kind: 'husk',
    name: 'Guarda Casca',
    habitat: 'Onda 2 · Guardião Pesado',
    description:
      'Guerreiro infectado resistente que salta sobre fossos de espinhos para esmagar o intruso.',
    loreRequiredDefeats: 2,
    lore: 'Outrora sentinelas juramentados dos portões subterrâneos. O juramento de proteger a passagem fundiu-se à praga, transformando disciplina ancestral em fúria cega.',
    spriteKey: 'husk_1',
  },
  {
    kind: 'boss',
    name: 'Guardião da Encruzilhada',
    habitat: 'Arena · Capítulo 1 (Abismo)',
    description:
      'Colosso corrompido armado com uma maça pesada. Gera ondas de choque ao saltar e invoca chuva de orbes.',
    loreRequiredDefeats: 1,
    lore: 'Uma armadura cerimonial roubada por um verme frágil que ansiava por força para proteger seus iguais. O peso da carapaça de ferro esmaga a pedra, mas sua verdadeira fragilidade se revela quando o elmo vacila.',
    spriteKey: 'boss_idle',
  },
  {
    kind: 'broken_vessel',
    name: 'Receptáculo Quebrado',
    habitat: 'Capítulo 2 · Cavernas da Infecção',
    description:
      'Casca partida tomada por esporos incandescentes. Ataca com investidas ágeis e erupções de orbes.',
    loreRequiredDefeats: 1,
    lore: 'Um irmão descartado nas profundezas cujo crânio rachado tornou-se berço para a infecção. Mesmo sem vontade própria, ainda empunha o ferrão com fúria frenética.',
    spriteKey: 'bv_idle_1',
  },
  {
    kind: 'nailmaster',
    name: 'Irmãos do Ferrão',
    habitat: 'Capítulo 3 · Santuário dos Mestres',
    description:
      'Dupla de mestres encapuzados (Oro e Mato) que coordenam cortes velozes, saltos giratórios e rajadas.',
    loreRequiredDefeats: 1,
    lore: 'Discípulos veteranos das artes ancestrais do ferrão. Unidos no santuário antes da ascensão, testam cada viajante com sincronia implacável de lâminas gêmeas.',
    spriteKey: 'nm_idle_1',
  },
  {
    kind: 'hollow_vessel',
    name: 'Receptáculo Maculado',
    habitat: 'Capítulo 4 · Ruínas da Superfície',
    description:
      'Guerreiro imponente de chifres ramificados que guarda a passagem final rumo à superfície.',
    loreRequiredDefeats: 1,
    lore: 'Ergue-se entre as ruínas banhadas pelo alvorecer, carregando um ferrão colossal e o fardo de uma praga antiga. Somente vencê-lo abre o caminho para o céu.',
    spriteKey: 'hv_idle_1',
  },
];

export function isBestiaryLoreUnlocked(
  entry: BestiaryEntryDef,
  record?: BestiaryRecord
): boolean {
  return (record?.defeated ?? 0) >= entry.loreRequiredDefeats;
}

export function createEmptyBestiaryStore(): BestiaryStore {
  return {
    crawlid: { encountered: false, defeated: 0 },
    vengefly: { encountered: false, defeated: 0 },
    aspid: { encountered: false, defeated: 0 },
    husk: { encountered: false, defeated: 0 },
    boss: { encountered: false, defeated: 0 },
    broken_vessel: { encountered: false, defeated: 0 },
    nailmaster: { encountered: false, defeated: 0 },
    hollow_vessel: { encountered: false, defeated: 0 },
  };
}

export function loadBestiaryStore(): BestiaryStore {
  const fallback = createEmptyBestiaryStore();
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BestiaryStore>;
    const kinds: EnemyKind[] = [
      'crawlid',
      'vengefly',
      'aspid',
      'husk',
      'boss',
      'broken_vessel',
      'nailmaster',
      'hollow_vessel',
    ];
    const result = createEmptyBestiaryStore();
    for (const k of kinds) {
      const rec = parsed[k];
      if (rec && typeof rec === 'object') {
        const defeated = typeof rec.defeated === 'number' && rec.defeated >= 0 ? rec.defeated : 0;
        const encountered = Boolean(rec.encountered) || defeated > 0;
        result[k] = { encountered, defeated };
      }
    }
    return result;
  } catch {
    return fallback;
  }
}

export function saveBestiaryStore(store: BestiaryStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

export function resetBestiaryStore(): BestiaryStore {
  const empty = createEmptyBestiaryStore();
  saveBestiaryStore(empty);
  return empty;
}

export function applyBestiaryEvent(
  store: BestiaryStore,
  event: BestiaryEvent
): { nextStore: BestiaryStore; newlyDiscovered: boolean } {
  const prev = store[event.kind] ?? { encountered: false, defeated: 0 };
  const wasUnlocked = prev.encountered || prev.defeated > 0;

  const nextRecord: BestiaryRecord = {
    encountered: true,
    defeated: event.type === 'defeat' ? prev.defeated + 1 : prev.defeated,
  };

  return {
    nextStore: {
      ...store,
      [event.kind]: nextRecord,
    },
    newlyDiscovered: !wasUnlocked,
  };
}
