import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Home,
  Mail,
  MoreHorizontal,
  Receipt,
  RefreshCw,
  Star,
  Target,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/firebaseAuth';
import {
  classifyGmailMessagesLocally,
  fetchGmailMessagesDirectly,
  GmailAuthError,
  safeReadJson,
} from './lib/gmailClient';
import { findNextCommitmentDue } from './lib/moneiMessages';
import {
  INITIAL_COMMITMENTS,
  INITIAL_DECORATIONS,
  INITIAL_GOALS,
  INITIAL_IMPORTANT_DATES,
} from './data/moneiDefaults';
import type {
  CasitaDecoration,
  CurrencyCode,
  ExpenseCategory,
  FixedCommitment,
  ImportantDate,
  LearnedRule,
  MoneiAppearance,
  Movement,
  MovementKind,
  MovementRecurrence,
  NavTab,
  PayFrequency,
  PurchaseGoal,
  SavingsEntry,
} from './types/monei';
import { MoneiRoomHero } from './components/MoneiRoomHero';
import { InicioView } from './components/InicioView';
import { GastosView } from './components/GastosView';
import { AhorrosView } from './components/AhorrosView';
import { MetasView } from './components/MetasView';
import { PlanView } from './components/PlanView';
import { CasitaView } from './components/CasitaView';

const STORAGE_KEY = 'monei_workspace_v1';

interface PersistedWorkspace {
  currency: CurrencyCode;
  monthlyIncome: number;
  payFrequency: PayFrequency;
  payDay: number;
  payDate: string;
  monthlySavingsGoal: number;
  savingsPausedThisMonth: boolean;
  savingsHistory: SavingsEntry[];
  movements: Movement[];
  learnedRules: LearnedRule[];
  goals: PurchaseGoal[];
  commitments: FixedCommitment[];
  importantDates: ImportantDate[];
  decorations: CasitaDecoration[];
  appearance: MoneiAppearance;
  starsBalance: number;
  hideBalances: boolean;
  favoriteQuotes: string[];
  claimedMilestones: string[];
}

function getDefaultWorkspace(): PersistedWorkspace {
  return {
    currency: 'PEN',
    monthlyIncome: 4200,
    payFrequency: 'mensual',
    payDay: 30,
    payDate: '2026-11-30',
    monthlySavingsGoal: 1000,
    savingsPausedThisMonth: false,
    savingsHistory: [
      {
        id: 'sav_1',
        amount: 300,
        date: '2026-11-15',
        note: 'Primer colchoncito de noviembre',
      },
    ],
    movements: [],
    learnedRules: [],
    goals: INITIAL_GOALS,
    commitments: INITIAL_COMMITMENTS,
    importantDates: INITIAL_IMPORTANT_DATES,
    decorations: INITIAL_DECORATIONS,
    appearance: 'clasica',
    starsBalance: 4,
    hideBalances: false,
    favoriteQuotes: [],
    claimedMilestones: [],
  };
}

function loadWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    const defaults = getDefaultWorkspace();
    return {
      ...defaults,
      ...parsed,
    };
  } catch {
    return getDefaultWorkspace();
  }
}

const SECTION_HEADINGS: Record<NavTab, { title: string; subtitle: string }> = {
  inicio: {
    title: 'Hola, bonita ♡',
    subtitle: 'Tu dinero, un poquito más en orden.',
  },
  gastos: {
    title: 'Gastos',
    subtitle: 'Registra y revisa en qué se va tu dinerito.',
  },
  ahorros: {
    title: 'Ahorros',
    subtitle: 'Tu colchoncito para lo que viene. ♡',
  },
  metas: {
    title: 'Metas',
    subtitle: 'Pequeños planes, grandes logros. ♡',
  },
  plan: {
    title: 'Plan',
    subtitle: 'Organiza tu mes y mantén el control. ♡',
  },
  casita: {
    title: 'Mi casita',
    subtitle: 'Decora, personaliza y hazla más tuya. ♡',
  },
};

type BottomNavTab = 'inicio' | 'gastos' | 'metas' | 'plan' | 'casita';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('inicio');
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(() =>
    loadWorkspace(),
  );
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Gmail OAuth state (access token is kept strictly in memory inside firebaseAuth.ts)
  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [gmailSyncNote, setGmailSyncNote] = useState<string | null>(null);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [workspace]);

  useEffect(() => {
    const unsub = initAuth(
      (user) => {
        setGmailUser(user);
        setGmailConnected(true);
      },
      (user) => {
        setGmailUser(user);
        setGmailConnected(false);
      },
    );
    return () => unsub();
  }, []);

  const syncGmailMessages = async (tokenOverride?: string) => {
    const token = tokenOverride || (await getAccessToken());
    if (!token) {
      setGmailConnected(false);
      setGmailError(
        'Vuelve a conectar tu cuenta de Gmail para leer tus correos recientes.',
      );
      return;
    }

    setIsSyncingGmail(true);
    setGmailError(null);
    try {
      const { emailAddress, messages } = await fetchGmailMessagesDirectly(
        token,
        15,
      );

      if (messages.length === 0) {
        setGmailSyncNote(
          'Revisé tu bandeja de Gmail y no encontré comprobantes ni recibos recientes todavía.',
        );
        setLastSyncAt(
          new Date().toLocaleTimeString('es-PE', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        );
        showToast('Gmail revisado ♡');
        return;
      }

      const res = await fetch('/api/gmail/classify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          emailAddress,
          messages,
          correctionsHistory: workspace.learnedRules,
          preferredCurrency: workspace.currency,
        }),
      });

      const parsed = await safeReadJson<{
        emailAddress?: string;
        scannedCount?: number;
        movements?: Movement[];
        summaryNote?: string;
        error?: string;
      }>(res);

      let incoming: Movement[] = [];
      let note = '';

      if (parsed.isHtml) {
        const localResult = classifyGmailMessagesLocally(
          messages,
          workspace.learnedRules,
          workspace.currency,
        );
        incoming = localResult.movements;
        note = localResult.summaryNote;
      } else if (!res.ok || !parsed.data) {
        throw new Error(
          parsed.data?.error ||
            parsed.textError ||
            'No pudimos revisar tu Gmail ahora.',
        );
      } else {
        incoming = parsed.data.movements || [];
        note =
          parsed.data.summaryNote ||
          `Revisé ${parsed.data.scannedCount ?? messages.length} correos recientes de tu Gmail. ♡`;
      }

      setWorkspace((prev) => {
        const manualMovements = prev.movements.filter(
          (m) => m.source === 'manual',
        );
        const existingReviewedMap = new Map(
          prev.movements
            .filter((m) => m.reviewedByUser)
            .map((m) => [m.id, m]),
        );

        const mergedGmail = incoming.map((item) => {
          const reviewed = existingReviewedMap.get(item.id);
          return reviewed ? reviewed : item;
        });

        const combined = [...mergedGmail, ...manualMovements].sort((a, b) =>
          b.date.localeCompare(a.date),
        );

        const earnedStar =
          incoming.length > 0 && prev.movements.length === 0 ? 2 : 0;

        return {
          ...prev,
          movements: combined,
          starsBalance: prev.starsBalance + earnedStar,
        };
      });

      setGmailSyncNote(note);
      setLastSyncAt(
        new Date().toLocaleTimeString('es-PE', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
      showToast('Gmail sincronizado con cariño ♡');
    } catch (err: unknown) {
      if (
        err instanceof GmailAuthError &&
        (err.statusCode === 401 || err.statusCode === 403)
      ) {
        clearCachedToken();
        setGmailConnected(false);
        setGmailError(err.message);
      } else {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'No pudimos conectar con tu Gmail en este momento.';
        setGmailError(
          msg.includes('Unexpected token')
            ? 'No pudimos leer la respuesta del servicio al revisar tu Gmail. Intenta nuevamente.'
            : msg,
        );
      }
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleConnectGmail = async () => {
    setIsConnectingGmail(true);
    setGmailError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setGmailUser(result.user);
        setGmailConnected(true);
        await syncGmailMessages(result.accessToken);
      }
    } catch (err: unknown) {
      const raw =
        err instanceof Error && err.message
          ? err.message
          : 'No se completó la conexión con Google.';
      setGmailError(
        raw.includes('Unexpected token')
          ? 'La ventana de Google no devolvió una respuesta válida. Intenta de nuevo.'
          : raw,
      );
    } finally {
      setIsConnectingGmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    await logout();
    setGmailUser(null);
    setGmailConnected(false);
    setGmailSyncNote(null);
    showToast('Gmail desconectado');
  };

  // Financial aggregations
  const totalExpenses = useMemo(
    () =>
      workspace.movements
        .filter(
          (m) =>
            m.kind === 'gasto' ||
            m.kind === 'suscripcion' ||
            m.kind === 'cuota',
        )
        .reduce((sum, m) => sum + m.amount, 0),
    [workspace.movements],
  );

  const detectedExtraIncome = useMemo(
    () =>
      workspace.movements
        .filter((m) => m.kind === 'ingreso')
        .reduce((sum, m) => sum + m.amount, 0),
    [workspace.movements],
  );

  const totalFixedCommitments = useMemo(
    () => workspace.commitments.reduce((sum, c) => sum + c.amount, 0),
    [workspace.commitments],
  );

  const totalSavings = useMemo(
    () => workspace.savingsHistory.reduce((sum, s) => sum + s.amount, 0),
    [workspace.savingsHistory],
  );

  const totalIncome = workspace.monthlyIncome + detectedExtraIncome;
  const availableMoney =
    totalIncome - totalFixedCommitments - totalExpenses - totalSavings;
  const monthlySavingCapacity =
    totalIncome - totalFixedCommitments - totalExpenses;

  const reviewNeededCount = useMemo(
    () =>
      workspace.movements.filter((m) => m.needsReview && !m.reviewedByUser)
        .length,
    [workspace.movements],
  );

  const placedDecorations = useMemo(
    () => workspace.decorations.filter((d) => d.unlocked && d.placed),
    [workspace.decorations],
  );

  const gmailMovements = useMemo(
    () => workspace.movements.filter((m) => m.source === 'gmail'),
    [workspace.movements],
  );

  const featuredGoal = useMemo(
    () => workspace.goals.find((g) => !g.paused) || workspace.goals[0] || null,
    [workspace.goals],
  );

  const unlockedDecorationsCount = useMemo(
    () => workspace.decorations.filter((d) => d.unlocked).length,
    [workspace.decorations],
  );

  const toggleFavoriteQuote = (quote: string) => {
    setWorkspace((prev) => {
      const exists = prev.favoriteQuotes.includes(quote);
      const next = exists
        ? prev.favoriteQuotes.filter((q) => q !== quote)
        : [quote, ...prev.favoriteQuotes].slice(0, 20);
      return { ...prev, favoriteQuotes: next };
    });
  };

  const handleClaimMilestone = (milestoneId: string) => {
    setWorkspace((prev) => {
      const claimed = prev.claimedMilestones || [];
      if (claimed.includes(milestoneId)) return prev;
      return {
        ...prev,
        claimedMilestones: [...claimed, milestoneId],
        starsBalance: prev.starsBalance + 1,
      };
    });
    showToast('¡Pasito completado! +1 ★ para su casita ♡');
  };

  const upcomingCommitment = useMemo(
    () => findNextCommitmentDue(workspace.commitments),
    [workspace.commitments],
  );

  const moneiMessageContext = useMemo(
    () => ({
      tab: activeTab,
      currency: workspace.currency,
      monthlyIncome: workspace.monthlyIncome,
      payDay: workspace.payDay,
      payDate: workspace.payDate,
      availableMoney,
      totalExpenses,
      totalFixedCommitments,
      totalSavings,
      monthlySavingsGoal: workspace.monthlySavingsGoal,
      savingsPausedThisMonth: workspace.savingsPausedThisMonth,
      reviewNeededCount,
      goals: workspace.goals,
      commitments: workspace.commitments,
      importantDates: workspace.importantDates,
      movements: workspace.movements,
      gmailConnected,
      starsBalance: workspace.starsBalance,
      unlockedDecorationsCount,
    }),
    [
      activeTab,
      workspace.currency,
      workspace.monthlyIncome,
      workspace.payDay,
      workspace.payDate,
      availableMoney,
      totalExpenses,
      totalFixedCommitments,
      totalSavings,
      workspace.monthlySavingsGoal,
      workspace.savingsPausedThisMonth,
      reviewNeededCount,
      workspace.goals,
      workspace.commitments,
      workspace.importantDates,
      workspace.movements,
      gmailConnected,
      workspace.starsBalance,
      unlockedDecorationsCount,
    ],
  );

  const todayFormatted = useMemo(() => {
    return new Date()
      .toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
      .toUpperCase();
  }, []);

  const bottomNavItems: Array<{
    id: BottomNavTab;
    label: string;
    icon: React.ReactNode;
    featured?: boolean;
  }> = [
    {
      id: 'gastos',
      label: reviewNeededCount > 0 ? `Gastos (${reviewNeededCount})` : 'Gastos',
      icon: <Receipt className="w-[20px] h-[20px]" />,
    },
    {
      id: 'metas',
      label: 'Metas',
      icon: <Target className="w-[20px] h-[20px]" />,
    },
    {
      id: 'inicio',
      label: 'Inicio',
      icon: <Home className="w-[22px] h-[22px]" />,
      featured: true,
    },
    {
      id: 'plan',
      label: 'Plan',
      icon: <Calendar className="w-[20px] h-[20px]" />,
    },
    {
      id: 'casita',
      label: 'Casita',
      icon: <MoreHorizontal className="w-[20px] h-[20px]" />,
    },
  ];

  const currentHeading = SECTION_HEADINGS[activeTab];
  const activeBottomTab: BottomNavTab =
    activeTab === 'ahorros' ? 'inicio' : activeTab;

  return (
    <div className="monei-app-shell">
      {/* Mascot App Top Header */}
      <header className="flex items-start justify-between pt-1.5 pb-1 px-0.5 gap-2">
        {activeTab === 'inicio' ? (
          <div className="min-w-0">
            <h1 className="font-display text-[24px] leading-tight font-extrabold tracking-[-0.5px] text-[#302435]">
              Hola, bonita <span className="text-[#E58CAD]">♡</span>
            </h1>
            <p className="text-xs font-bold text-[#7A6783] mt-0.5">
              {todayFormatted}
            </p>
          </div>
        ) : (
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('inicio')}
              className="font-display text-[15px] leading-none font-extrabold tracking-[-0.6px] text-[#7A6783] hover:text-[#302435] whitespace-nowrap"
            >
              monei<span className="text-[#E58CAD]">.</span>
            </button>
            <h1 className="font-display text-[22px] leading-tight font-extrabold tracking-[-0.5px] text-[#302435] mt-0.5">
              {currentHeading.title}
            </h1>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('casita')}
            aria-label="Estrellitas y casita de Monei"
            className="monei-glass-pill h-9.5 px-3 text-[13px] font-extrabold inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap"
          >
            <Star className="w-4 h-4 text-[#D99B26] fill-[#F5C55B]" />
            <span>{workspace.starsBalance}</span>
          </button>

          {gmailConnected ? (
            <button
              type="button"
              onClick={() => syncGmailMessages()}
              disabled={isSyncingGmail}
              aria-label="Sincronizar Gmail"
              className="monei-glass-pill h-9.5 px-3 text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#8A62BE] ${
                  isSyncingGmail ? 'animate-spin' : ''
                }`}
              />
              <span>{isSyncingGmail ? '...' : 'Gmail'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnectGmail}
              disabled={isConnectingGmail}
              aria-label="Conectar Gmail"
              className="monei-glass-pill h-9.5 px-3 text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mail className="w-4 h-4 text-[#8A62BE]" />
              <span>{isConnectingGmail ? '...' : 'Gmail'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Soft Non-Blocking Mobile Toast */}
      {toast && (
        <div
          role="status"
          className="mb-2 px-4 py-2.5 rounded-2xl bg-[#302435] text-white text-[13px] font-semibold text-center shadow-md"
        >
          {toast}
        </div>
      )}

      {/* Open Borderless Mascot Stage */}
      <MoneiRoomHero
        messageContext={moneiMessageContext}
        appearance={workspace.appearance}
        placedDecorations={placedDecorations}
        favoriteQuotes={workspace.favoriteQuotes}
        onToggleFavoriteQuote={toggleFavoriteQuote}
      />

      {/* Active Screen Content */}
      <main>
        {activeTab === 'inicio' && (
          <InicioView
            currency={workspace.currency}
            hideBalances={workspace.hideBalances}
            onToggleHideBalances={() =>
              setWorkspace((p) => ({
                ...p,
                hideBalances: !p.hideBalances,
              }))
            }
            monthlyIncome={workspace.monthlyIncome}
            payFrequency={workspace.payFrequency}
            payDay={workspace.payDay}
            payDate={workspace.payDate}
            onUpdateSalary={(income, frequency, day, dateStr) => {
              setWorkspace((p) => ({
                ...p,
                monthlyIncome: income,
                payFrequency: frequency,
                payDay: day,
                payDate: dateStr,
              }));
              showToast('Sueldo y fecha de pago guardados ♡');
            }}
            monthlySavingsGoal={workspace.monthlySavingsGoal}
            totalExpenses={totalExpenses}
            totalFixedCommitments={totalFixedCommitments}
            totalSavings={totalSavings}
            availableMoney={availableMoney}
            reviewNeededCount={reviewNeededCount}
            movements={workspace.movements}
            goals={workspace.goals}
            commitments={workspace.commitments}
            featuredGoal={featuredGoal}
            gmailConnected={gmailConnected}
            gmailEmail={gmailUser?.email || null}
            isConnectingGmail={isConnectingGmail}
            isSyncingGmail={isSyncingGmail}
            gmailSyncNote={gmailSyncNote}
            gmailError={gmailError}
            lastSyncAt={lastSyncAt}
            upcomingCommitment={upcomingCommitment}
            favoriteQuotes={workspace.favoriteQuotes}
            claimedMilestones={workspace.claimedMilestones || []}
            onClaimMilestone={handleClaimMilestone}
            onAddQuickExpense={(expense) => {
              setWorkspace((p) => ({
                ...p,
                movements: [
                  {
                    id: `manual_${Date.now()}`,
                    source: 'manual',
                    merchant: expense.merchant,
                    amount: expense.amount,
                    currency: p.currency,
                    date: expense.date,
                    kind: 'gasto',
                    recurrence: 'espontaneo',
                    category: expense.category,
                    installmentInfo: null,
                    confidence: 'alta',
                    needsReview: false,
                    reviewedByUser: true,
                  },
                  ...p.movements,
                ],
              }));
              showToast('Gasto anotado con Monei ♡');
            }}
            onAddQuickSavings={(amount, note) => {
              setWorkspace((p) => ({
                ...p,
                savingsPausedThisMonth: false,
                savingsHistory: [
                  {
                    id: `sav_${Date.now()}`,
                    amount,
                    date: new Date().toISOString().slice(0, 10),
                    note,
                  },
                  ...p.savingsHistory,
                ],
                starsBalance: p.starsBalance + 1,
              }));
              showToast('Ahorro guardado +1 ★');
            }}
            onToggleFavoriteQuote={toggleFavoriteQuote}
            onConnectGmail={handleConnectGmail}
            onSyncGmail={() => syncGmailMessages()}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'gastos' && (
          <GastosView
            currency={workspace.currency}
            hideBalances={workspace.hideBalances}
            monthlyIncome={workspace.monthlyIncome}
            movements={workspace.movements}
            learnedRules={workspace.learnedRules}
            gmailConnected={gmailConnected}
            isConnectingGmail={isConnectingGmail}
            isSyncingGmail={isSyncingGmail}
            onConnectGmail={handleConnectGmail}
            onSyncGmail={() => syncGmailMessages()}
            onAddManualMovement={(m) => {
              setWorkspace((p) => ({
                ...p,
                movements: [
                  {
                    ...m,
                    id: `manual_${Date.now()}`,
                    source: 'manual',
                  },
                  ...p.movements,
                ],
              }));
              showToast('Movimiento anotado ♡');
            }}
            onReclassifyMovement={(
              id: string,
              updates: {
                kind: MovementKind;
                category: ExpenseCategory;
                recurrence: MovementRecurrence;
              },
              saveRule: boolean,
            ) => {
              setWorkspace((p) => {
                const target = p.movements.find((m) => m.id === id);
                const updatedMovements = p.movements.map((m) =>
                  m.id === id
                    ? {
                        ...m,
                        ...updates,
                        needsReview: false,
                        reviewedByUser: true,
                      }
                    : m,
                );

                let nextRules = p.learnedRules;
                if (saveRule && target) {
                  const cleanPattern = target.merchant.trim();
                  const withoutDup = p.learnedRules.filter(
                    (r) =>
                      r.merchantPattern.toLowerCase() !==
                      cleanPattern.toLowerCase(),
                  );
                  nextRules = [
                    {
                      id: `rule_${Date.now()}`,
                      merchantPattern: cleanPattern,
                      preferredKind: updates.kind,
                      preferredCategory: updates.category,
                      preferredRecurrence: updates.recurrence,
                      note: 'Aprendido de tu revisión',
                      createdAt: new Date().toISOString(),
                    },
                    ...withoutDup,
                  ];
                }

                return {
                  ...p,
                  movements: updatedMovements,
                  learnedRules: nextRules,
                  starsBalance: p.starsBalance + 1,
                };
              });
              showToast('Monei aprendió tu preferencia +1 ★');
            }}
            onDeleteMovement={(id) =>
              setWorkspace((p) => ({
                ...p,
                movements: p.movements.filter((m) => m.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'ahorros' && (
          <AhorrosView
            currency={workspace.currency}
            hideBalances={workspace.hideBalances}
            totalSavings={totalSavings}
            monthlySavingsGoal={workspace.monthlySavingsGoal}
            monthlySavingCapacity={monthlySavingCapacity}
            savingsPausedThisMonth={workspace.savingsPausedThisMonth}
            savingsHistory={workspace.savingsHistory}
            savingsGoals={workspace.goals}
            onBackToInicio={() => setActiveTab('inicio')}
            onAddSavings={(amount, note) => {
              setWorkspace((p) => ({
                ...p,
                savingsPausedThisMonth: false,
                savingsHistory: [
                  {
                    id: `sav_${Date.now()}`,
                    amount,
                    date: new Date().toISOString().slice(0, 10),
                    note,
                  },
                  ...p.savingsHistory,
                ],
                starsBalance: p.starsBalance + 1,
              }));
              showToast('Ahorro guardado +1 ★');
            }}
            onUpdateMonthlySavingsGoal={(goal) =>
              setWorkspace((p) => ({ ...p, monthlySavingsGoal: goal }))
            }
            onTogglePauseSavings={() => {
              setWorkspace((p) => ({
                ...p,
                savingsPausedThisMonth: !p.savingsPausedThisMonth,
              }));
              showToast('Está bien, bonita. Sin presiones ♡');
            }}
          />
        )}

        {activeTab === 'metas' && (
          <MetasView
            currency={workspace.currency}
            hideBalances={workspace.hideBalances}
            goals={workspace.goals}
            monthlyAvailableMargin={monthlySavingCapacity}
            onAddGoal={(goal) => {
              setWorkspace((p) => ({
                ...p,
                goals: [...p.goals, { ...goal, id: `goal_${Date.now()}` }],
                starsBalance: p.starsBalance + 1,
              }));
              showToast('Meta creada +1 ★');
            }}
            onContributeGoal={(id, amount) => {
              setWorkspace((p) => ({
                ...p,
                goals: p.goals.map((g) =>
                  g.id === id
                    ? { ...g, savedAmount: g.savedAmount + amount }
                    : g,
                ),
                starsBalance: p.starsBalance + 1,
              }));
              showToast('Aporte sumado +1 ★');
            }}
            onTogglePauseGoal={(id) =>
              setWorkspace((p) => ({
                ...p,
                goals: p.goals.map((g) =>
                  g.id === id ? { ...g, paused: !g.paused } : g,
                ),
              }))
            }
          />
        )}

        {activeTab === 'plan' && (
          <PlanView
            currency={workspace.currency}
            hideBalances={workspace.hideBalances}
            monthlyIncome={workspace.monthlyIncome}
            detectedExtraIncome={detectedExtraIncome}
            payFrequency={workspace.payFrequency}
            payDay={workspace.payDay}
            payDate={workspace.payDate}
            commitments={workspace.commitments}
            importantDates={workspace.importantDates}
            gmailMovements={gmailMovements}
            onUpdateSalary={(income, frequency, day, dateStr) => {
              setWorkspace((p) => ({
                ...p,
                monthlyIncome: income,
                payFrequency: frequency,
                payDay: day,
                payDate: dateStr,
              }));
              showToast('Sueldo y fecha de pago guardados ♡');
            }}
            onToggleCommitmentPaid={(id) =>
              setWorkspace((p) => ({
                ...p,
                commitments: p.commitments.map((c) =>
                  c.id === id ? { ...c, paidThisMonth: !c.paidThisMonth } : c,
                ),
              }))
            }
            onAddCommitment={(c) => {
              setWorkspace((p) => ({
                ...p,
                commitments: [
                  ...p.commitments,
                  { ...c, id: `fix_${Date.now()}` },
                ],
                starsBalance: p.starsBalance + 1,
              }));
              showToast('Pago agregado a tu plan +1 ★');
            }}
            onDeleteCommitment={(id) =>
              setWorkspace((p) => ({
                ...p,
                commitments: p.commitments.filter((c) => c.id !== id),
              }))
            }
            onAddImportantDate={(d) => {
              setWorkspace((p) => ({
                ...p,
                importantDates: [
                  ...p.importantDates,
                  { ...d, id: `date_${Date.now()}` },
                ],
              }));
              showToast('Recordatorio guardado ♡');
            }}
            onDeleteImportantDate={(id) =>
              setWorkspace((p) => ({
                ...p,
                importantDates: p.importantDates.filter((d) => d.id !== id),
              }))
            }
          />
        )}

        {activeTab === 'casita' && (
          <CasitaView
            starsBalance={workspace.starsBalance}
            decorations={workspace.decorations}
            appearance={workspace.appearance}
            currency={workspace.currency}
            gmailConnected={gmailConnected}
            gmailEmail={gmailUser?.email || null}
            isConnectingGmail={isConnectingGmail}
            learnedRules={workspace.learnedRules}
            onUnlockDecoration={(id) => {
              setWorkspace((p) => {
                const target = p.decorations.find((d) => d.id === id);
                if (
                  !target ||
                  target.unlocked ||
                  p.starsBalance < target.costStars
                ) {
                  return p;
                }
                return {
                  ...p,
                  starsBalance: p.starsBalance - target.costStars,
                  decorations: p.decorations.map((d) =>
                    d.id === id ? { ...d, unlocked: true, placed: true } : d,
                  ),
                };
              });
              showToast('¡Decoración desbloqueada para siempre! ♡');
            }}
            onTogglePlaceDecoration={(id) =>
              setWorkspace((p) => ({
                ...p,
                decorations: p.decorations.map((d) =>
                  d.id === id && d.unlocked
                    ? { ...d, placed: !d.placed }
                    : d,
                ),
              }))
            }
            onChangeAppearance={(appearance) => {
              setWorkspace((p) => ({ ...p, appearance }));
              showToast('Estilo actualizado ♡');
            }}
            onChangeCurrency={(currency) =>
              setWorkspace((p) => ({ ...p, currency }))
            }
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={handleDisconnectGmail}
            onRemoveLearnedRule={(id) =>
              setWorkspace((p) => ({
                ...p,
                learnedRules: p.learnedRules.filter((r) => r.id !== id),
              }))
            }
            onResetAllData={() => {
              localStorage.removeItem(STORAGE_KEY);
              setWorkspace(getDefaultWorkspace());
              showToast('Datos locales restablecidos');
            }}
          />
        )}
      </main>

      {/* 5-Tab Bottom Navigation with Centered Featured Inicio */}
      <nav aria-label="Navegación principal" className="monei-bottom-nav">
        {bottomNavItems.map((item) => {
          const active = activeBottomTab === item.id;
          if (item.featured) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-end gap-1 pb-0.5 group"
              >
                <span
                  className={`w-12 h-12 -mt-6 rounded-[18px] flex items-center justify-center ring-4 ring-white transition-all ${
                    active
                      ? 'bg-[#302435] text-white shadow-[0_8px_20px_rgba(48,36,53,0.28)] scale-105'
                      : 'bg-gradient-to-br from-[#B88CE0] to-[#EA8AB1] text-white shadow-[0_6px_16px_rgba(169,130,212,0.32)] group-hover:scale-105'
                  }`}
                >
                  {item.icon}
                </span>
                <span
                  className={`text-[11.5px] whitespace-nowrap ${
                    active
                      ? 'text-[#302435] font-extrabold'
                      : 'text-[#76528E] font-bold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[17px] text-[11.5px] transition-colors ${
                active
                  ? 'bg-[#F3E1F7] text-[#6B4887] font-extrabold'
                  : 'text-[#7D6C84] font-semibold'
              }`}
            >
              {item.icon}
              <span className="whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
