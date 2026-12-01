import { formatMoney } from './format';
import type {
  CurrencyCode,
  FixedCommitment,
  ImportantDate,
  Movement,
  NavTab,
  PurchaseGoal,
} from '../types/monei';

export type MascotPose =
  | 'tranquila'
  | 'feliz'
  | 'preocupada'
  | 'enfocada'
  | 'descanso'
  | 'casita';

export interface DailyMoneiStatus {
  message: string;
  moodLabel: string;
  pose: MascotPose;
  upcomingCommitment: { title: string; daysUntil: number } | null;
}

export interface WeeklyBudgetSnapshot {
  daysLeftInMonth: number;
  weeksLeftApprox: number;
  weeklyAllowance: number;
  dailyAllowance: number;
}

export interface SpendingLeaksSummary {
  smallExpensesCount: number;
  smallExpensesTotal: number;
  subscriptionsTotal: number;
  subscriptionsCount: number;
  topCategory: string | null;
  topCategoryTotal: number;
  topCategoryPctOfIncome: number;
}

export function calculateWeeklyBudget(
  availableMoney: number,
  now = new Date(),
): WeeklyBudgetSnapshot {
  const year = now.getFullYear();
  const month = now.getMonth();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const today = now.getDate();
  const daysLeftInMonth = Math.max(1, totalDays - today + 1);
  const weeksLeftApprox = Math.max(1, daysLeftInMonth / 7);

  return {
    daysLeftInMonth,
    weeksLeftApprox,
    weeklyAllowance: availableMoney / weeksLeftApprox,
    dailyAllowance: availableMoney / daysLeftInMonth,
  };
}

export function analyzeSpendingLeaks(
  movements: Movement[],
  monthlyIncome: number,
): SpendingLeaksSummary {
  const expenses = movements.filter(
    (m) =>
      m.kind === 'gasto' || m.kind === 'suscripcion' || m.kind === 'cuota',
  );

  const smallThreshold = Math.min(
    80,
    Math.max(35, Math.round(monthlyIncome * 0.025)),
  );
  const smallExpenses = expenses.filter(
    (m) => m.kind === 'gasto' && m.amount <= smallThreshold,
  );
  const smallExpensesTotal = smallExpenses.reduce((s, m) => s + m.amount, 0);

  const subs = expenses.filter(
    (m) => m.kind === 'suscripcion' || m.category === 'Suscripciones',
  );
  const subscriptionsTotal = subs.reduce((s, m) => s + m.amount, 0);

  const byCat = new Map<string, number>();
  for (const m of expenses) {
    byCat.set(m.category, (byCat.get(m.category) || 0) + m.amount);
  }
  let topCategory: string | null = null;
  let topCategoryTotal = 0;
  for (const [cat, total] of byCat.entries()) {
    if (total > topCategoryTotal) {
      topCategory = cat;
      topCategoryTotal = total;
    }
  }

  const topCategoryPctOfIncome =
    monthlyIncome > 0
      ? Math.round((topCategoryTotal / monthlyIncome) * 100)
      : 0;

  return {
    smallExpensesCount: smallExpenses.length,
    smallExpensesTotal,
    subscriptionsTotal,
    subscriptionsCount: subs.length,
    topCategory,
    topCategoryTotal,
    topCategoryPctOfIncome,
  };
}

export function findNextCommitmentDue(
  commitments: FixedCommitment[],
  now = new Date(),
): { title: string; daysUntil: number } | null {
  const today = now.getDate();
  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
  ).getDate();

  let best: { title: string; daysUntil: number } | null = null;
  for (const c of commitments) {
    if (c.paidThisMonth) continue;
    const diff =
      c.dueDay >= today ? c.dueDay - today : daysInMonth - today + c.dueDay;
    if (diff <= 4 && (!best || diff < best.daysUntil)) {
      best = { title: c.title, daysUntil: diff };
    }
  }
  return best;
}

export interface MoneiMessageContext {
  tab: NavTab;
  currency: CurrencyCode;
  monthlyIncome: number;
  payDay: number;
  payDate?: string;
  availableMoney: number;
  totalExpenses: number;
  totalFixedCommitments: number;
  totalSavings: number;
  monthlySavingsGoal: number;
  savingsPausedThisMonth: boolean;
  reviewNeededCount: number;
  goals: PurchaseGoal[];
  commitments: FixedCommitment[];
  importantDates: ImportantDate[];
  movements: Movement[];
  gmailConnected: boolean;
  starsBalance: number;
  unlockedDecorationsCount: number;
}

function getDaySeed(now: Date): number {
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function getWeekdayGreeting(now: Date): string {
  switch (now.getDay()) {
    case 1:
      return 'Lunes tranquilo, bonita: organizamos tu semana poquito a poquito. ♡';
    case 2:
      return 'Martes en calma: cada pequeño orden con tu dinero suma paz. ♡';
    case 3:
      return 'Mitad de semana: revisemos juntas cómo va tu dinerito hoy. ♡';
    case 4:
      return 'Jueves suave: vas construyendo hábitos bonitos sin apuros. ♡';
    case 5:
      return 'Viernes con cariño: disfruta tu fin de semana cuidando tu plan. ♡';
    case 6:
      return 'Sábado ligero: tu casita y tus cuentas siguen en orden contigo. ♡';
    default:
      return 'Domingo de descanso: mañana empieza una nueva oportunidad. ♡';
  }
}

/**
 * Selects ONE automatic daily message & character state based on today's calendar date
 * and the user's real financial situation (no manual switching).
 */
export function getDailyMoneiStatus(
  ctx: MoneiMessageContext,
  now = new Date(),
): DailyMoneiStatus {
  const weekly = calculateWeeklyBudget(ctx.availableMoney, now);
  const leaks = analyzeSpendingLeaks(ctx.movements, ctx.monthlyIncome);
  const upcomingCommitment = findNextCommitmentDue(ctx.commitments, now);
  const today = now.getDate();
  const daySeed = getDaySeed(now);
  let daysToPayday =
    ctx.payDay >= today ? ctx.payDay - today : 30 - today + ctx.payDay;
  if (ctx.payDate) {
    const parsedPay = new Date(`${ctx.payDate}T00:00:00`);
    if (!Number.isNaN(parsedPay.getTime())) {
      const todayMid = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
      const diffDays = Math.round(
        (parsedPay.getTime() - todayMid.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diffDays >= 0) {
        daysToPayday = diffDays;
      }
    }
  }

  const activeGoals = ctx.goals.filter((g) => !g.paused);
  const completedGoal = activeGoals.find(
    (g) => g.savedAmount >= g.targetAmount,
  );
  const closestGoal = activeGoals
    .slice()
    .sort(
      (a, b) => b.savedAmount / b.targetAmount - a.savedAmount / a.targetAmount,
    )[0];

  if (ctx.tab === 'inicio') {
    if (ctx.availableMoney < 0) {
      return {
        moodLabel: 'Alerta suave · Cuidemos tus gastos',
        pose: 'descanso',
        upcomingCommitment,
        message:
          'Está bien, bonita. Si este mes se apretó, mañana es otra oportunidad. ♡',
      };
    }

    if (upcomingCommitment) {
      const when =
        upcomingCommitment.daysUntil === 0
          ? 'hoy'
          : upcomingCommitment.daysUntil === 1
            ? 'mañana'
            : `en ${upcomingCommitment.daysUntil} días`;
      return {
        moodLabel: 'Curiosa · Recordatorio suave',
        pose: 'enfocada',
        upcomingCommitment,
        message: `Recordatorio: ${upcomingCommitment.title} se renueva ${when}. ♡`,
      };
    }

    if (daysToPayday === 0 || daysToPayday === 1) {
      return {
        moodLabel: 'Feliz · Día de cobro',
        pose: 'feliz',
        upcomingCommitment,
        message:
          '¡Tu pago está aquí! Apartemos un poquito para ti antes de gastar. ♡',
      };
    }

    if (
      ctx.monthlySavingsGoal > 0 &&
      ctx.totalSavings >= ctx.monthlySavingsGoal
    ) {
      return {
        moodLabel: 'Logro · ¡Meta alcanzada!',
        pose: 'feliz',
        upcomingCommitment,
        message: '¡Qué orgullo! Ya alcanzaste tu meta de ahorro del mes. ♡',
      };
    }

    const dailyPool = [
      getWeekdayGreeting(now),
      `Para esta semana tienes ${formatMoney(Math.max(0, weekly.weeklyAllowance), ctx.currency)} con calma. ♡`,
      'Vamos poquito a poquito, bonita. No necesitas hacerlo perfecto hoy. ♡',
    ];
    return {
      moodLabel: 'Descanso · Todo en orden',
      pose: 'tranquila',
      upcomingCommitment,
      message: dailyPool[daySeed % dailyPool.length],
    };
  }

  if (ctx.tab === 'gastos') {
    if (ctx.reviewNeededCount > 0) {
      return {
        moodLabel: 'Curiosa · Revisando algo',
        pose: 'preocupada',
        upcomingCommitment,
        message: `Tengo ${ctx.reviewNeededCount} movimiento(s) para confirmar contigo y no contar doble. ♡`,
      };
    }

    if (ctx.totalExpenses > ctx.monthlyIncome * 0.65 && ctx.monthlyIncome > 0) {
      return {
        moodLabel: 'Preocupada · Gasto alto',
        pose: 'preocupada',
        upcomingCommitment,
        message:
          'Este mes salieron varias cositas; cuidemos el resto poquito a poquito. ♡',
      };
    }

    if (leaks.smallExpensesCount >= 3) {
      return {
        moodLabel: 'Curiosa · Revisando hormigas',
        pose: 'enfocada',
        upcomingCommitment,
        message: `Hoy noté ${leaks.smallExpensesCount} compritas pequeñas que suman ${formatMoney(leaks.smallExpensesTotal, ctx.currency)}. ♡`,
      };
    }

    const gastosPool = [
      'Mirar tus gastos no es para regañarte, es para recuperar tu tranquilidad. ♡',
      'Cada recibo ordenado es una preocupación menos en tu cabecita. ♡',
    ];
    return {
      moodLabel: 'Enfocada · Organizando',
      pose: 'enfocada',
      upcomingCommitment,
      message: gastosPool[daySeed % gastosPool.length],
    };
  }

  if (ctx.tab === 'ahorros') {
    if (ctx.savingsPausedThisMonth) {
      return {
        moodLabel: 'Descanso · Sin culpas',
        pose: 'descanso',
        upcomingCommitment,
        message: 'Está bien, bonita. Mañana es otra oportunidad. ♡',
      };
    }

    if (
      ctx.monthlySavingsGoal > 0 &&
      ctx.totalSavings >= ctx.monthlySavingsGoal
    ) {
      return {
        moodLabel: 'Logro · ¡Meta alcanzada!',
        pose: 'feliz',
        upcomingCommitment,
        message: `¡Llegaste a tu meta de ahorro de ${formatMoney(ctx.totalSavings, ctx.currency)}! ♡`,
      };
    }

    const ahorrosPool = [
      ctx.totalSavings > 0
        ? `Ya guardaste ${formatMoney(ctx.totalSavings, ctx.currency)} en tu colchoncito. ♡`
        : 'Guardar aunque sea poquito también cuenta muchísimo, bonita. ♡',
      'Tu colchoncito crece gotita a gotita, a tu propio ritmo. ♡',
    ];
    return {
      moodLabel: 'Satisfecha · Buen progreso',
      pose: 'feliz',
      upcomingCommitment,
      message: ahorrosPool[daySeed % ahorrosPool.length],
    };
  }

  if (ctx.tab === 'metas') {
    if (completedGoal) {
      return {
        moodLabel: 'Logro · ¡Meta alcanzada!',
        pose: 'feliz',
        upcomingCommitment,
        message: `¡Cumpliste "${completedGoal.title}"! Qué orgullo caminar contigo. ♡`,
      };
    }

    if (closestGoal) {
      const pct = Math.min(
        100,
        Math.round((closestGoal.savedAmount / closestGoal.targetAmount) * 100),
      );
      return {
        moodLabel: 'Satisfecha · Buen progreso',
        pose: pct >= 75 ? 'feliz' : 'tranquila',
        upcomingCommitment,
        message: `Tu meta "${closestGoal.title}" va al ${pct}%. La cuidamos juntas. ♡`,
      };
    }

    return {
      moodLabel: 'Tranquila · Estado base',
      pose: 'tranquila',
      upcomingCommitment,
      message:
        'Tus sueños merecen paciencia y cariño, nunca presión ni deudas feas. ♡',
    };
  }

  if (ctx.tab === 'plan') {
    const freeAfterFixed = ctx.monthlyIncome - ctx.totalFixedCommitments;
    if (freeAfterFixed < 0) {
      return {
        moodLabel: 'Alerta suave · Ajustando tu plan',
        pose: 'preocupada',
        upcomingCommitment,
        message:
          'Tus pagos fijos superan tu ingreso base; ajustemos juntas con calma. ♡',
      };
    }

    return {
      moodLabel: 'Planificación · Organizando tu mes',
      pose: 'enfocada',
      upcomingCommitment,
      message: `Tras tus pagos fijos te quedan ${formatMoney(freeAfterFixed, ctx.currency)} para tu mes. ♡`,
    };
  }

  return {
    moodLabel: 'Descanso · Todo en orden',
    pose: 'casita',
    upcomingCommitment,
    message: `Llevas ${ctx.unlockedDecorationsCount} objeto(s) desbloqueado(s) que nunca se pierden. ♡`,
  };
}
