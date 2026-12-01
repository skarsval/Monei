import type {
  CasitaDecoration,
  FixedCommitment,
  ImportantDate,
  PurchaseGoal,
} from '../types/monei';

export const INITIAL_GOALS: PurchaseGoal[] = [
  {
    id: 'goal_laptop',
    title: 'Mi próxima laptop',
    targetAmount: 6000,
    savedAmount: 2450,
    targetMonths: 12,
    paused: false,
    iconKey: 'laptop',
    notes: 'Para trabajar y estudiar tranquila sin presiones.',
  },
  {
    id: 'goal_viaje',
    title: 'Viaje soñado',
    targetAmount: 1000,
    savedAmount: 300,
    targetMonths: 4,
    paused: false,
    iconKey: 'plane',
    notes: 'Un fin de semana para descansar.',
  },
];

export const INITIAL_COMMITMENTS: FixedCommitment[] = [
  {
    id: 'fix_alquiler',
    title: 'Vivienda / Servicios básicos',
    amount: 950,
    dueDay: 5,
    kind: 'fijo',
    paidThisMonth: true,
    source: 'manual',
  },
  {
    id: 'fix_internet',
    title: 'Internet y telefonía',
    amount: 120,
    dueDay: 15,
    kind: 'fijo',
    paidThisMonth: false,
    source: 'manual',
  },
  {
    id: 'fix_streaming',
    title: 'Plataforma de música / series',
    amount: 45,
    dueDay: 22,
    kind: 'suscripcion',
    paidThisMonth: false,
    source: 'manual',
  },
];

export const INITIAL_IMPORTANT_DATES: ImportantDate[] = [
  {
    id: 'date_1',
    title: 'Vencimiento internet y telefonía',
    date: '2026-12-15',
    note: 'Pago automático programado',
  },
  {
    id: 'date_2',
    title: 'Cierre de estado de cuenta',
    date: '2026-12-20',
    note: 'Buen día para revisar con Monei',
  },
];

export const INITIAL_DECORATIONS: CasitaDecoration[] = [
  {
    id: 'deco_alfombra',
    name: 'Alfombra lavanda tejida',
    category: 'Alfombras',
    costStars: 0,
    description: 'Suave y calientita para la sala de Monei.',
    unlocked: true,
    placed: true,
  },
  {
    id: 'deco_lampara_hongo',
    name: 'Lámpara hongo perlada',
    category: 'Lámparas',
    costStars: 0,
    description: 'Da una luz cálida cuando revisas tus cuentas.',
    unlocked: true,
    placed: true,
  },
  {
    id: 'deco_plantita',
    name: 'Helecho colgante de ventana',
    category: 'Plantas y flores',
    costStars: 2,
    description: 'Crece poquito a poquito con cada meta que cuidas.',
    unlocked: false,
    placed: false,
  },
  {
    id: 'deco_cojin_estrella',
    name: 'Cojín estrellita pastel',
    category: 'Cojines',
    costStars: 2,
    description: 'Para que Monei descanse cómoda en su sillón.',
    unlocked: false,
    placed: false,
  },
  {
    id: 'deco_sofa_lila',
    name: 'Sofá nube lavanda',
    category: 'Sofás y muebles',
    costStars: 4,
    description: 'El rincón favorito de la sala para tardes tranquilas.',
    unlocked: false,
    placed: false,
  },
  {
    id: 'deco_cuadro_flor',
    name: 'Cuadro floral de cerámica',
    category: 'Cuadros',
    costStars: 3,
    description: 'Un detallito lindo en la pared de su casita.',
    unlocked: false,
    placed: false,
  },
  {
    id: 'deco_taza_te',
    name: 'Taza de té y libros pastel',
    category: 'Accesorios pequeños',
    costStars: 2,
    description: 'Para acompañar tus momentos de planificación mensual.',
    unlocked: false,
    placed: false,
  },
];

export const MONEI_PHILOSOPHY_QUOTES = [
  'Vamos poquito a poquito, bonita. ♡',
  'Está bien, bonita. Mañana es otra oportunidad. ♡',
  'Tu dinero, un poquito más en orden.',
  'Cada pequeño paso cuenta, sin apuros ni culpas.',
];
