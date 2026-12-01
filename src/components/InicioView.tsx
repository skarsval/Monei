import React, { useState } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Heart,
  Mail,
  MessageCircleHeart,
  PiggyBank,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  ExpenseCategory,
  FixedCommitment,
  Movement,
  NavTab,
  PayFrequency,
  PurchaseGoal,
} from '../types/monei';
import { formatMoney, formatShortDate } from '../lib/format';
import { safeReadJson } from '../lib/gmailClient';
import { calculateWeeklyBudget } from '../lib/moneiMessages';

interface InicioViewProps {
  currency: CurrencyCode;
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  monthlyIncome: number;
  payFrequency: PayFrequency;
  payDay: number;
  payDate: string;
  onUpdateSalary: (
    income: number,
    frequency: PayFrequency,
    payDay: number,
    payDate: string,
  ) => void;
  monthlySavingsGoal: number;
  totalExpenses: number;
  totalFixedCommitments: number;
  totalSavings: number;
  availableMoney: number;
  reviewNeededCount: number;
  movements: Movement[];
  goals: PurchaseGoal[];
  commitments: FixedCommitment[];
  featuredGoal: PurchaseGoal | null;
  gmailConnected: boolean;
  gmailEmail: string | null;
  isConnectingGmail: boolean;
  isSyncingGmail: boolean;
  gmailSyncNote: string | null;
  gmailError: string | null;
  lastSyncAt: string | null;
  upcomingCommitment: { title: string; daysUntil: number } | null;
  favoriteQuotes: string[];
  claimedMilestones: string[];
  onClaimMilestone: (milestoneId: string) => void;
  onAddQuickExpense: (expense: {
    merchant: string;
    amount: number;
    category: ExpenseCategory;
    date: string;
  }) => void;
  onAddQuickSavings: (amount: number, note: string) => void;
  onToggleFavoriteQuote: (quote: string) => void;
  onConnectGmail: () => void;
  onSyncGmail: () => void;
  onNavigate: (tab: NavTab) => void;
}

type SheetTab = 'salary' | 'quick_add';
type QuickEntryMode = 'gasto' | 'ahorro';

const QUICK_CATEGORIES: ExpenseCategory[] = [
  'Comida',
  'Compras',
  'Transporte',
  'Servicios',
  'Entretenimiento',
  'Salud',
  'Otros',
];

export const InicioView: React.FC<InicioViewProps> = ({
  currency,
  hideBalances,
  onToggleHideBalances,
  monthlyIncome,
  payFrequency,
  payDay,
  payDate,
  onUpdateSalary,
  monthlySavingsGoal,
  totalExpenses,
  totalFixedCommitments,
  totalSavings,
  availableMoney,
  reviewNeededCount,
  movements,
  goals,
  commitments,
  featuredGoal,
  gmailConnected,
  gmailEmail,
  isConnectingGmail,
  isSyncingGmail,
  gmailSyncNote,
  gmailError,
  lastSyncAt,
  upcomingCommitment,
  favoriteQuotes,
  claimedMilestones,
  onClaimMilestone,
  onAddQuickExpense,
  onAddQuickSavings,
  onToggleFavoriteQuote,
  onConnectGmail,
  onSyncGmail,
  onNavigate,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<SheetTab>('salary');

  // Salary draft state inside Bottom Sheet
  const [incomeDraft, setIncomeDraft] = useState(String(monthlyIncome));
  const [payDateDraft, setPayDateDraft] = useState(payDate);
  const [payFreqDraft, setPayFreqDraft] = useState<PayFrequency>(payFrequency);

  // Quick-add expense/savings draft state inside Bottom Sheet
  const [quickMode, setQuickMode] = useState<QuickEntryMode>('gasto');
  const [quickMerchant, setQuickMerchant] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickCategory, setQuickCategory] = useState<ExpenseCategory>('Comida');
  const [quickDate, setQuickDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [quickNote, setQuickNote] = useState('');

  // Below-fold insight + saved quotes
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [showSavedQuotes, setShowSavedQuotes] = useState(false);

  const weeklySnapshot = calculateWeeklyBudget(availableMoney);
  const savingsPct =
    monthlySavingsGoal > 0
      ? Math.min(100, Math.round((totalSavings / monthlySavingsGoal) * 100))
      : 0;

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const milestones = [
    {
      key: `${currentMonthPrefix}_sueldo`,
      label: 'Sueldo',
      unlocked: monthlyIncome > 0,
    },
    {
      key: `${currentMonthPrefix}_recibos`,
      label: 'Recibos',
      unlocked: gmailConnected || movements.length > 0,
    },
    {
      key: `${currentMonthPrefix}_ahorro`,
      label: 'Ahorro',
      unlocked: totalSavings > 0,
    },
    {
      key: `${currentMonthPrefix}_meta`,
      label: 'Meta',
      unlocked:
        goals.some((g) => g.savedAmount > 0) ||
        commitments.some((c) => c.paidThisMonth),
    },
  ];
  const unlockedCount = milestones.filter((m) => m.unlocked).length;
  const trackFillPct = Math.round(((unlockedCount - 0.35) / 4) * 100);

  const openSheet = (tab: SheetTab, mode: QuickEntryMode = 'gasto') => {
    setSheetTab(tab);
    if (tab === 'salary') {
      setIncomeDraft(String(monthlyIncome));
      setPayDateDraft(payDate);
      setPayFreqDraft(payFrequency);
    } else {
      setQuickMode(mode);
      setQuickAmount('');
      setQuickMerchant('');
      setQuickNote('');
      setQuickDate(new Date().toISOString().slice(0, 10));
    }
    setSheetOpen(true);
  };

  const handleSaveSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(incomeDraft);
    const parsedDate = new Date(`${payDateDraft}T00:00:00`);
    const resolvedDay = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.getDate()
      : payDay;
    if (Number.isFinite(parsed) && parsed >= 0) {
      onUpdateSalary(
        Number(parsed.toFixed(2)),
        payFreqDraft,
        resolvedDay,
        payDateDraft || payDate,
      );
    }
    setSheetOpen(false);
  };

  const handleSaveQuickEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(quickAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    if (quickMode === 'gasto') {
      onAddQuickExpense({
        merchant: quickMerchant.trim() || 'Gasto del día',
        amount: Number(parsed.toFixed(2)),
        category: quickCategory,
        date: quickDate || new Date().toISOString().slice(0, 10),
      });
    } else {
      onAddQuickSavings(
        Number(parsed.toFixed(2)),
        quickNote.trim() || 'Ahorro rápido con Monei',
      );
    }
    setSheetOpen(false);
  };

  const handleExplainFinances = async () => {
    setLoadingExplain(true);
    setExplainError(null);
    try {
      const categoryTotals = new Map<string, number>();
      for (const m of movements) {
        if (m.kind === 'gasto' || m.kind === 'suscripcion' || m.kind === 'cuota') {
          categoryTotals.set(
            m.category,
            (categoryTotals.get(m.category) || 0) + m.amount,
          );
        }
      }
      let topCategory = 'General';
      let maxVal = 0;
      for (const [cat, val] of categoryTotals.entries()) {
        if (val > maxVal) {
          maxVal = val;
          topCategory = cat;
        }
      }

      const res = await fetch('/api/insights/explain', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyIncome,
          totalExpenses,
          totalFixed: totalFixedCommitments,
          totalSavings,
          topCategory,
          currencySymbol: currency === 'PEN' ? 'S/' : currency === 'EUR' ? '€' : '$',
        }),
      });
      const parsed = await safeReadJson<{ explanation?: string; error?: string }>(res);
      if (parsed.isHtml || !res.ok || !parsed.data) {
        throw new Error(
          parsed.data?.error ||
            parsed.textError ||
            'No se pudo generar la explicación.',
        );
      }
      setAiExplanation(parsed.data.explanation || null);
    } catch (err: unknown) {
      setExplainError((err as Error).message);
    } finally {
      setLoadingExplain(false);
    }
  };

  const recentMovements = movements.slice(0, 3);
  const featuredGoalPct = featuredGoal
    ? Math.min(
        100,
        Math.round((featuredGoal.savedAmount / featuredGoal.targetAmount) * 100),
      )
    : 0;

  // Context-aware primary CTA
  const primaryAction =
    reviewNeededCount > 0
      ? {
          label: `Revisar ${reviewNeededCount} recibo(s) con Monei`,
          onClick: () => onNavigate('gastos'),
          disabled: false,
        }
      : !gmailConnected
        ? {
            label: isConnectingGmail ? 'Conectando Gmail...' : 'Conectar mi Gmail',
            onClick: onConnectGmail,
            disabled: isConnectingGmail,
          }
        : {
            label: 'Anotar gasto o ahorro',
            onClick: () => openSheet('quick_add', 'gasto'),
            disabled: false,
          };

  return (
    <div className="space-y-4">
      {/* 2 Crisp White Status Cards anchored at Monei's feet */}
      <div className="-mt-2 grid grid-cols-2 gap-3 relative z-10">
        <div className="bg-white rounded-[22px] p-4 border border-[#F0E6F6] shadow-[0_10px_24px_rgba(105,72,119,0.09)] flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6E5B77] truncate">
              <Wallet className="w-4 h-4 text-[#9B6FC7] shrink-0" />
              <span>Calma del mes</span>
            </span>
            <button
              type="button"
              onClick={onToggleHideBalances}
              aria-label={hideBalances ? 'Mostrar montos' : 'Ocultar montos'}
              className="p-1 -mr-1 text-[#9E8BA9] hover:text-[#302435] transition-colors shrink-0"
            >
              {hideBalances ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => openSheet('salary')}
            className="text-left mt-1.5 group focus:outline-none"
          >
            <strong
              className={`block font-display text-[24px] leading-tight font-extrabold tracking-tight tabular-nums truncate ${
                availableMoney < 0 ? 'text-[#B84A6A]' : 'text-[#302435]'
              }`}
            >
              {formatMoney(availableMoney, currency, hideBalances)}
            </strong>
            <span className="mt-1 block text-xs font-semibold text-[#7A6783] group-hover:text-[#5F3F75] truncate tabular-nums">
              {formatMoney(
                Math.max(0, weeklySnapshot.weeklyAllowance),
                currency,
                hideBalances,
              )}
              /sem · editar sueldo ›
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('ahorros')}
          className="bg-white rounded-[22px] p-4 border border-[#F0E6F6] shadow-[0_10px_24px_rgba(105,72,119,0.09)] text-left flex flex-col justify-between min-w-0"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6E5B77] truncate">
              <PiggyBank className="w-4 h-4 text-[#E1739C] shrink-0" />
              <span>Ahorro</span>
            </span>
            <span className="text-xs font-extrabold text-[#B86A92] tabular-nums">
              {formatMoney(totalSavings, currency, hideBalances)}
            </span>
          </div>

          <div className="mt-1.5">
            <strong className="block font-display text-[24px] leading-tight font-extrabold tracking-tight text-[#302435] tabular-nums">
              {savingsPct}%
            </strong>
            <div className="mt-2 h-2 w-full rounded-full bg-[#F1E6F6] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#B88CE0] to-[#EA8AB1] transition-all duration-300"
                style={{ width: `${savingsPct}%` }}
              />
            </div>
          </div>
        </button>
      </div>

      {/* Interactive Milestone Reward Track ("Pasitos con Monei") */}
      <div className="bg-white/95 rounded-[22px] px-4 py-3.5 border border-[#EFE5F6] shadow-[0_6px_18px_rgba(105,72,119,0.05)]">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <span className="text-[13px] font-extrabold text-[#302435]">
            Pasitos con Monei
          </span>
          <span className="text-xs font-bold text-[#7F5DA5] tabular-nums">
            {unlockedCount}/4 este mes
          </span>
        </div>

        <div className="relative px-1.5">
          <div className="h-2 rounded-full bg-[#EFE6F5] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF9D7E] via-[#EA88AE] to-[#B48BE0] transition-all duration-300"
              style={{ width: `${Math.max(8, Math.min(100, trackFillPct))}%` }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1 -mt-2.5">
            {milestones.map((m) => {
              const claimed = claimedMilestones.includes(m.key);
              return (
                <div key={m.key} className="flex flex-col items-center text-center">
                  <span
                    className={`w-3.5 h-3.5 rounded-full border-2 shadow-xs transition-colors ${
                      claimed
                        ? 'bg-[#A982D4] border-white'
                        : m.unlocked
                          ? 'bg-[#E98EAE] border-white'
                          : 'bg-white border-[#DDD0E8]'
                    }`}
                  />
                  <span className="mt-1.5 text-xs font-bold text-[#4C3955]">
                    {m.label}
                  </span>

                  {claimed ? (
                    <span className="mt-1 inline-flex items-center gap-0.5 text-[11.5px] font-bold text-[#6E5485] px-2 py-0.5 rounded-full bg-[#F4EBFB]">
                      <Check className="w-3 h-3" />
                      <span>Listo</span>
                    </span>
                  ) : m.unlocked ? (
                    <button
                      type="button"
                      onClick={() => onClaimMilestone(m.key)}
                      className="mt-1 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FFF5D9] border border-[#F3D78B] text-[11px] font-extrabold text-[#8A6216] hover:bg-[#FEEBB8] active:scale-95 transition-all whitespace-nowrap"
                    >
                      <Star className="w-3 h-3 fill-[#F5C55B] text-[#D99B26]" />
                      <span>+1 ★</span>
                    </button>
                  ) : (
                    <span className="mt-1 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#F6F2F9] text-[11px] font-semibold text-[#8E7D99]">
                      ★ +1
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Single Bold Dark-Plum Primary Action Button + Quiet Secondary Links */}
      <div className="space-y-2 pt-0.5">
        <button
          type="button"
          onClick={primaryAction.onClick}
          disabled={primaryAction.disabled}
          className="w-full min-h-[52px] rounded-2xl bg-[#302435] hover:bg-[#3C2D43] active:scale-[0.985] disabled:opacity-60 text-white font-display text-[15px] font-bold tracking-tight shadow-[0_10px_24px_rgba(48,36,53,0.18)] transition-all flex items-center justify-center gap-2 px-4"
        >
          <span>{primaryAction.label}</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-2.5 text-[13px] font-semibold text-[#6E5B77]">
          <button
            type="button"
            onClick={() => openSheet('quick_add', 'gasto')}
            className="inline-flex items-center gap-1 hover:text-[#302435] py-1"
          >
            <Plus className="w-4 h-4 text-[#9B6FC7]" />
            <span>Anotar gasto o ahorro</span>
          </button>
          <span aria-hidden="true" className="text-[#D4C3DE]">
            ·
          </span>
          <button
            type="button"
            onClick={() => openSheet('salary')}
            className="hover:text-[#302435] py-1"
          >
            Sueldo: {payDate ? formatShortDate(payDate) : `Día ${payDay}`}
          </button>
        </div>
      </div>

      {/* Gmail / Sync Inline Feedback if active */}
      {(gmailError || gmailSyncNote) && (
        <div className="space-y-2">
          {gmailError && (
            <div className="p-3.5 rounded-2xl bg-[#FFF1F4] border border-[#F6CDD8] text-[13px] text-[#9D2E4B]">
              {gmailError}
            </div>
          )}
          {gmailSyncNote && (
            <div className="p-3.5 rounded-2xl bg-white border border-[#EAE0F4] text-[13px] text-[#3F2E56]">
              {gmailSyncNote}
            </div>
          )}
        </div>
      )}

      {/* Clean Below-Fold Section: Hoy con Monei */}
      <div className="pt-1 space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-[17px] font-extrabold tracking-tight text-[#302435]">
            Hoy con Monei
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="text-[13px] font-bold text-[#7F5DA5] hover:text-[#302435]"
          >
            Ver tu plan →
          </button>
        </div>

        <div className="monei-card space-y-3.5">
          {upcomingCommitment && (
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="w-full pb-3 border-b border-[#F2EAF3] flex items-center gap-3 text-left"
            >
              <div className="w-10 h-10 rounded-[14px] bg-[#FFF2F7] text-[#D86C93] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <b className="block text-sm font-bold text-[#302435] truncate">
                  {upcomingCommitment.title}
                </b>
                <small className="block text-xs text-[#7A6783] mt-0.5">
                  {upcomingCommitment.daysUntil === 0
                    ? 'Toca cubrirlo hoy, bonita.'
                    : upcomingCommitment.daysUntil === 1
                      ? 'Vence o se renueva mañana.'
                      : `Faltan ${upcomingCommitment.daysUntil} días para este pago.`}
                </small>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9B88AE] shrink-0" />
            </button>
          )}

          {featuredGoal && (
            <button
              type="button"
              onClick={() => onNavigate('metas')}
              className="w-full flex items-center gap-3 text-left"
            >
              <div className="w-10 h-10 rounded-[14px] bg-[#F7E7F5] text-[#D86C93] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm font-bold text-[#302435] truncate">
                    Meta: {featuredGoal.title}
                  </b>
                  <span className="text-[13px] font-extrabold text-[#76528E] tabular-nums shrink-0">
                    {featuredGoalPct}%
                  </span>
                </div>
                <div className="monei-progress-track mt-2">
                  <div
                    className="monei-progress-fill"
                    style={{ width: `${featuredGoalPct}%` }}
                  />
                </div>
              </div>
            </button>
          )}

          <div className="pt-3 border-t border-[#F2EAF3] flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[14px] bg-[#F2E9FB] text-[#8A62BE] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#302435] truncate">
                  {gmailConnected ? 'Recibos de Gmail' : 'Gmail automático'}
                </p>
                <p className="text-xs text-[#7A6783] truncate">
                  {gmailConnected && gmailEmail
                    ? `${gmailEmail}${lastSyncAt ? ` · ${lastSyncAt}` : ''}`
                    : 'Detecta compras sin anotar a mano'}
                </p>
              </div>
            </div>

            {gmailConnected ? (
              <button
                type="button"
                onClick={onSyncGmail}
                disabled={isSyncingGmail}
                className="px-3.5 py-2 rounded-xl bg-[#F5ECFC] hover:bg-[#EADBF7] text-[#6E5485] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingGmail ? 'animate-spin' : ''}`}
                />
                <span>{isSyncingGmail ? 'Leyendo' : 'Sincronizar'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectGmail}
                disabled={isConnectingGmail}
                className="px-3.5 py-2 rounded-xl bg-[#F5ECFC] hover:bg-[#EADBF7] text-[#6E5485] text-xs font-bold shrink-0"
              >
                {isConnectingGmail ? '...' : 'Conectar'}
              </button>
            )}
          </div>
        </div>

        {/* Gentle AI Explanation, Saved Quotes & Recent Movements */}
        <div className="monei-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[15px] font-bold text-[#302435]">
                ¿Qué significan mis números?
              </h3>
              <p className="text-xs text-[#7A6783]">
                Explicación suave y sin juicios.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExplainFinances}
              disabled={loadingExplain}
              className="monei-btn-soft px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A982D4]" />
              <span>{loadingExplain ? 'Pensando...' : 'Leer mi mes'}</span>
            </button>
          </div>

          {explainError && (
            <p className="text-xs text-[#9D2E4B]">{explainError}</p>
          )}

          {aiExplanation && (
            <div className="p-3.5 rounded-2xl bg-[#F9F4FD] border border-[#E8DDF5] text-[13px] text-[#302435] leading-relaxed">
              {aiExplanation}
            </div>
          )}

          {favoriteQuotes.length > 0 && (
            <div className="pt-2.5 border-t border-[#F2EAF3] space-y-2">
              <button
                type="button"
                onClick={() => setShowSavedQuotes((p) => !p)}
                className="w-full flex items-center justify-between text-[13px] font-bold text-[#76528E]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircleHeart className="w-4 h-4 text-[#D85A7F]" />
                  <span>Mensajitos guardados · {favoriteQuotes.length}</span>
                </span>
                <span className="text-xs text-[#8E5BC2]">
                  {showSavedQuotes ? 'Ocultar' : 'Ver'}
                </span>
              </button>

              {showSavedQuotes && (
                <ul className="space-y-1.5">
                  {favoriteQuotes.map((quote) => (
                    <li
                      key={quote}
                      className="p-3 rounded-2xl bg-[#FFF6FA] border border-[#F3DCE7] flex items-start justify-between gap-2 text-[13px] text-[#4E3140]"
                    >
                      <span className="leading-snug">{quote}</span>
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteQuote(quote)}
                        aria-label="Quitar mensajito guardado"
                        className="text-[#D85A7F] shrink-0 p-1"
                      >
                        <Heart className="w-4 h-4 fill-[#D85A7F]" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {recentMovements.length > 0 && (
            <div className="pt-2.5 border-t border-[#F2EAF3]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13.5px] font-bold text-[#302435]">
                  Movimientos recientes
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('gastos')}
                  className="text-xs font-bold text-[#C2769B]"
                >
                  Ver todos
                </button>
              </div>
              <ul className="divide-y divide-[#F2EAF3]">
                {recentMovements.map((m) => (
                  <li
                    key={m.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-bold text-[#302435] truncate">
                        {m.merchant}
                      </p>
                      <p className="text-xs text-[#7A6783] truncate">
                        {m.category} · {formatShortDate(m.date)}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                        m.kind === 'transferencia_propia'
                          ? 'text-[#8D7C91] line-through'
                          : m.kind === 'ingreso'
                            ? 'text-[#2D7A59]'
                            : 'text-[#302435]'
                      }`}
                    >
                      {m.kind === 'ingreso' ? '+' : ''}
                      {formatMoney(m.amount, currency, hideBalances)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Tactile Slide-Up Bottom Sheet for Salary/PayDate & Quick Expense/Savings */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#302435]/40 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Editar sueldo o anotar movimiento"
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-[28px] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] shadow-2xl border-t border-[#EFE5F6]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-[#E2D6EA] rounded-full mx-auto mb-3.5" />

            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="inline-flex p-1 rounded-2xl bg-[#F5EEFB]">
                <button
                  type="button"
                  onClick={() => setSheetTab('salary')}
                  className={`px-3.5 py-2 rounded-xl text-[13px] font-bold transition-colors ${
                    sheetTab === 'salary'
                      ? 'bg-white text-[#302435] shadow-xs'
                      : 'text-[#7A6783]'
                  }`}
                >
                  Sueldo y fecha
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab('quick_add')}
                  className={`px-3.5 py-2 rounded-xl text-[13px] font-bold transition-colors ${
                    sheetTab === 'quick_add'
                      ? 'bg-white text-[#302435] shadow-xs'
                      : 'text-[#7A6783]'
                  }`}
                >
                  Anotar rápido
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-full bg-[#F7F1FC] text-[#6E5B77] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sheetTab === 'salary' ? (
              <form onSubmit={handleSaveSalary} className="space-y-3.5">
                <div className="grid grid-cols-3 gap-2 p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#EFE5F6] text-[13px]">
                  <div>
                    <span className="text-xs text-[#7A6783]">Pagos fijos</span>
                    <p className="font-bold text-[#302435] tabular-nums mt-0.5">
                      {formatMoney(totalFixedCommitments, currency, hideBalances)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[#7A6783]">Gastos</span>
                    <p className="font-bold text-[#302435] tabular-nums mt-0.5">
                      {formatMoney(totalExpenses, currency, hideBalances)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[#7A6783]">Ahorros</span>
                    <p className="font-bold text-[#302435] tabular-nums mt-0.5">
                      {formatMoney(totalSavings, currency, hideBalances)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                      Tu sueldo ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={incomeDraft}
                      onChange={(e) => setIncomeDraft(e.target.value)}
                      className="w-full px-3 py-2.5 text-[15px] border border-[#DFCFEA] rounded-xl bg-white text-[#302435] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                      ¿En qué fecha te pagan?
                    </label>
                    <input
                      type="date"
                      value={payDateDraft}
                      onChange={(e) => setPayDateDraft(e.target.value)}
                      className="w-full px-2.5 py-2.5 text-[13px] border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                    Frecuencia de pago
                  </label>
                  <select
                    value={payFreqDraft}
                    onChange={(e) =>
                      setPayFreqDraft(e.target.value as PayFrequency)
                    }
                    className="w-full px-3 py-2.5 text-sm border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                  >
                    <option value="mensual">Pago mensual</option>
                    <option value="quincenal">Pago quincenal</option>
                    <option value="variable">Ingreso variable</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[50px] rounded-2xl bg-[#302435] text-white font-display text-[15px] font-bold"
                >
                  Guardar sueldo y fecha
                </button>
              </form>
            ) : (
              <form onSubmit={handleSaveQuickEntry} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickMode('gasto')}
                    className={`min-h-[44px] rounded-xl text-[13px] font-bold border transition-colors ${
                      quickMode === 'gasto'
                        ? 'bg-[#FFF0F6] border-[#E990B1] text-[#6B334E]'
                        : 'bg-[#FAF6FD] border-[#EFE5F6] text-[#7A6783]'
                    }`}
                  >
                    Anotar un gasto
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickMode('ahorro')}
                    className={`min-h-[44px] rounded-xl text-[13px] font-bold border transition-colors ${
                      quickMode === 'ahorro'
                        ? 'bg-[#F3EBFC] border-[#A982D4] text-[#4E316A]'
                        : 'bg-[#FAF6FD] border-[#EFE5F6] text-[#7A6783]'
                    }`}
                  >
                    Guardar un ahorro
                  </button>
                </div>

                {quickMode === 'gasto' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                          ¿En qué fue?
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Cafecito, taxi"
                          value={quickMerchant}
                          onChange={(e) => setQuickMerchant(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                          Monto ({currency})
                        </label>
                        <input
                          type="number"
                          min="0.1"
                          step="0.5"
                          required
                          placeholder="0.00"
                          value={quickAmount}
                          onChange={(e) => setQuickAmount(e.target.value)}
                          className="w-full px-3 py-2.5 text-[15px] border border-[#DFCFEA] rounded-xl bg-white text-[#302435] tabular-nums font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                          Categoría
                        </label>
                        <select
                          value={quickCategory}
                          onChange={(e) =>
                            setQuickCategory(e.target.value as ExpenseCategory)
                          }
                          className="w-full px-2.5 py-2.5 text-sm border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                        >
                          {QUICK_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                          Fecha
                        </label>
                        <input
                          type="date"
                          value={quickDate}
                          onChange={(e) => setQuickDate(e.target.value)}
                          className="w-full px-2.5 py-2.5 text-[13px] border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                        ¿Cuánto guardaste? ({currency})
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="5"
                        required
                        placeholder="50"
                        value={quickAmount}
                        onChange={(e) => setQuickAmount(e.target.value)}
                        className="w-full px-3 py-2.5 text-[15px] border border-[#DFCFEA] rounded-xl bg-white text-[#302435] tabular-nums font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                        Nota (opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Para mi meta ♡"
                        value={quickNote}
                        onChange={(e) => setQuickNote(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm border border-[#DFCFEA] rounded-xl bg-white text-[#302435]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[50px] rounded-2xl bg-[#302435] text-white font-display text-[15px] font-bold"
                >
                  {quickMode === 'gasto'
                    ? 'Guardar gasto con Monei'
                    : 'Guardar ahorro +1 ★'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
