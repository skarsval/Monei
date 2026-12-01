export type NavTab = 'inicio' | 'gastos' | 'ahorros' | 'metas' | 'plan' | 'casita';

export type CurrencyCode = 'PEN' | 'USD' | 'MXN' | 'EUR';

export type PayFrequency = 'mensual' | 'quincenal' | 'variable';

export type MovementKind =
  | 'gasto'
  | 'ingreso'
  | 'transferencia_propia'
  | 'suscripcion'
  | 'cuota';

export type MovementRecurrence =
  | 'fijo'
  | 'variable'
  | 'espontaneo'
  | 'recurrente';

export type ExpenseCategory =
  | 'Compras'
  | 'Comida'
  | 'Servicios'
  | 'Suscripciones'
  | 'Transporte'
  | 'Salud'
  | 'Entretenimiento'
  | 'Otros';

export type ClassificationConfidence = 'alta' | 'media' | 'dudosa';

export interface InstallmentInfo {
  current: number;
  total: number;
  interestFree: boolean;
}

export interface Movement {
  id: string;
  source: 'gmail' | 'manual';
  merchant: string;
  amount: number;
  currency: string;
  date: string; // YYYY-MM-DD
  kind: MovementKind;
  recurrence: MovementRecurrence;
  category: ExpenseCategory;
  installmentInfo: InstallmentInfo | null;
  confidence: ClassificationConfidence;
  needsReview: boolean;
  reviewedByUser?: boolean;
  moneiQuestion?: string;
  emailSubject?: string;
  emailFrom?: string;
  emailSnippet?: string;
}

export interface LearnedRule {
  id: string;
  merchantPattern: string;
  preferredKind: MovementKind;
  preferredCategory: ExpenseCategory;
  preferredRecurrence: MovementRecurrence;
  note: string;
  createdAt: string;
}

export interface PurchaseGoal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  targetMonths: number;
  paused: boolean;
  iconKey: 'laptop' | 'plane' | 'home' | 'gift' | 'sparkle';
  notes?: string;
}

export interface FixedCommitment {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
  kind: 'fijo' | 'suscripcion' | 'cuota';
  paidThisMonth: boolean;
  source?: 'gmail' | 'manual';
}

export interface ImportantDate {
  id: string;
  title: string;
  date: string;
  note?: string;
}

export interface CasitaDecoration {
  id: string;
  name: string;
  category: 'Plantas y flores' | 'Cojines' | 'Lámparas' | 'Sofás y muebles' | 'Alfombras' | 'Cuadros' | 'Accesorios pequeños';
  costStars: number;
  description: string;
  unlocked: boolean;
  placed: boolean;
}

export type MoneiAppearance =
  | 'clasica'
  | 'monito'
  | 'audifonos'
  | 'boina'
  | 'lentes'
  | 'estudio'
  | 'jardin';

export interface SavingsEntry {
  id: string;
  amount: number;
  date: string;
  note: string;
}
