import React, { useMemo, useState } from 'react';
import {
  Car,
  Check,
  Film,
  HeartPulse,
  HelpCircle,
  Package,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  Zap,
} from 'lucide-react';
import type {
  CurrencyCode,
  ExpenseCategory,
  LearnedRule,
  Movement,
  MovementKind,
  MovementRecurrence,
} from '../types/monei';
import { formatMoney, formatShortDate } from '../lib/format';
import { analyzeSpendingLeaks } from '../lib/moneiMessages';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GastosViewProps {
  currency: CurrencyCode;
  hideBalances: boolean;
  monthlyIncome: number;
  movements: Movement[];
  learnedRules: LearnedRule[];
  gmailConnected: boolean;
  isConnectingGmail: boolean;
  isSyncingGmail: boolean;
  onConnectGmail: () => void;
  onSyncGmail: () => void;
  onAddManualMovement: (m: Omit<Movement, 'id' | 'source'>) => void;
  onReclassifyMovement: (
    id: string,
    updates: {
      kind: MovementKind;
      category: ExpenseCategory;
      recurrence: MovementRecurrence;
    },
    saveRule: boolean,
  ) => void;
  onDeleteMovement: (id: string) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Compras',
  'Comida',
  'Servicios',
  'Suscripciones',
  'Transporte',
  'Salud',
  'Entretenimiento',
  'Otros',
];

function CategoryIcon({ category }: { category: ExpenseCategory }) {
  switch (category) {
    case 'Compras':
      return <ShoppingBag className="w-4 h-4" />;
    case 'Comida':
      return <Utensils className="w-4 h-4" />;
    case 'Servicios':
      return <Zap className="w-4 h-4" />;
    case 'Suscripciones':
      return <Repeat className="w-4 h-4" />;
    case 'Transporte':
      return <Car className="w-4 h-4" />;
    case 'Salud':
      return <HeartPulse className="w-4 h-4" />;
    case 'Entretenimiento':
      return <Film className="w-4 h-4" />;
    default:
      return <Package className="w-4 h-4" />;
  }
}

type FilterMode = 'todos' | 'gastos' | 'fijos' | 'cuotas' | 'propias';

export const GastosView: React.FC<GastosViewProps> = ({
  currency,
  hideBalances,
  monthlyIncome,
  movements,
  learnedRules,
  gmailConnected,
  isConnectingGmail,
  isSyncingGmail,
  onConnectGmail,
  onSyncGmail,
  onAddManualMovement,
  onReclassifyMovement,
  onDeleteMovement,
}) => {
  const [filter, setFilter] = useState<FilterMode>('todos');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Compras');
  const [kind, setKind] = useState<MovementKind>('gasto');
  const [recurrence, setRecurrence] = useState<MovementRecurrence>('espontaneo');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const reviewQueue = useMemo(
    () => movements.filter((m) => m.needsReview && !m.reviewedByUser),
    [movements],
  );

  const countableExpenses = useMemo(
    () =>
      movements.filter(
        (m) =>
          m.kind === 'gasto' ||
          m.kind === 'suscripcion' ||
          m.kind === 'cuota',
      ),
    [movements],
  );

  const totalSpent = useMemo(
    () => countableExpenses.reduce((acc, m) => acc + m.amount, 0),
    [countableExpenses],
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const m of countableExpenses) {
      map.set(m.category, (map.get(m.category) || 0) + m.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [countableExpenses]);

  const spendingLeaks = useMemo(
    () => analyzeSpendingLeaks(movements, monthlyIncome),
    [movements, monthlyIncome],
  );

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      if (filter === 'gastos') return m.kind === 'gasto';
      if (filter === 'fijos')
        return (
          m.kind === 'suscripcion' ||
          m.recurrence === 'fijo' ||
          m.recurrence === 'recurrente'
        );
      if (filter === 'cuotas') return m.kind === 'cuota';
      if (filter === 'propias') return m.kind === 'transferencia_propia';
      return true;
    });
  }, [movements, filter]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!merchant.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }
    onAddManualMovement({
      merchant: merchant.trim(),
      amount: Number(numericAmount.toFixed(2)),
      currency,
      date,
      kind,
      recurrence,
      category,
      installmentInfo: null,
      confidence: 'alta',
      needsReview: false,
      reviewedByUser: true,
    });
    setMerchant('');
    setAmount('');
    setShowAddForm(false);
  };

  const kindLabel = (k: MovementKind) => {
    switch (k) {
      case 'transferencia_propia':
        return 'Entre cuentas propias';
      case 'suscripcion':
        return 'Suscripción';
      case 'cuota':
        return 'En cuotas';
      case 'ingreso':
        return 'Ingreso';
      default:
        return 'Gasto';
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Main Total Spent Card */}
      <div className="monei-card space-y-3.5">
        <div>
          <p className="text-xs tracking-[1.2px] uppercase text-[#7A6783] font-extrabold">
            Total de gastos este mes
          </p>
          <p className="mt-1 font-display text-[32px] leading-tight font-extrabold tracking-tight text-[#302435] tabular-nums">
            {formatMoney(totalSpent, currency, hideBalances)}
          </p>
          <p className="mt-1 text-xs text-[#7A6783]">
            Las transferencias entre tus cuentas no se cuentan doble.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="monei-btn-primary flex-1 min-h-[44px] py-2.5 px-3 text-[13.5px] inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddForm ? 'Cerrar' : 'Anotar gasto'}</span>
          </button>

          {gmailConnected ? (
            <button
              type="button"
              onClick={onSyncGmail}
              disabled={isSyncingGmail}
              className="monei-btn-soft min-h-[44px] py-2.5 px-3.5 text-[13px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncingGmail ? 'animate-spin' : ''}`}
              />
              <span>{isSyncingGmail ? 'Leyendo...' : 'Gmail'}</span>
            </button>
          ) : (
            <GoogleSignInButton
              onClick={onConnectGmail}
              disabled={isConnectingGmail}
              label={isConnectingGmail ? '...' : 'Leer Gmail'}
            />
          )}
        </div>
      </div>

      {/* Category Rows Card */}
      {categoryBreakdown.length > 0 && (
        <div className="monei-card space-y-3">
          <div>
            <p className="text-xs tracking-[1.2px] uppercase text-[#7A6783] font-extrabold mb-1.5">
              ¿A dónde se fue tu dinero?
            </p>
            <ul className="divide-y divide-[#F2EAF3]">
              {categoryBreakdown.slice(0, 4).map(([cat, val]) => (
                <li key={cat} className="py-2.5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-[#F7E7F5] text-[#8A62BE] flex items-center justify-center shrink-0">
                    <CategoryIcon category={cat} />
                  </div>
                  <span className="flex-1 text-sm font-bold text-[#302435] truncate">
                    {cat}
                  </span>
                  <span className="text-sm font-extrabold text-[#302435] tabular-nums whitespace-nowrap">
                    {formatMoney(val, currency, hideBalances)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {(spendingLeaks.smallExpensesCount > 0 ||
            spendingLeaks.subscriptionsCount > 0) && (
            <div className="pt-3 border-t border-[#F2EAF3] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#76528E]">
                <Search className="w-4 h-4 text-[#A982D4]" />
                <span>Radar suave de gastos hormiga</span>
              </div>
              {spendingLeaks.smallExpensesCount > 0 && (
                <p className="text-[13px] text-[#5D4969] leading-snug">
                  <strong className="text-[#302435] tabular-nums">
                    {spendingLeaks.smallExpensesCount} comprita(s) pequeña(s)
                  </strong>{' '}
                  sumaron{' '}
                  <strong className="text-[#302435] tabular-nums">
                    {formatMoney(
                      spendingLeaks.smallExpensesTotal,
                      currency,
                      hideBalances,
                    )}
                  </strong>{' '}
                  este mes.
                </p>
              )}
              {spendingLeaks.subscriptionsCount > 0 && (
                <p className="text-[13px] text-[#5D4969] leading-snug">
                  Tus{' '}
                  <strong className="text-[#302435]">
                    {spendingLeaks.subscriptionsCount} suscripción(es)
                  </strong>{' '}
                  suman{' '}
                  <strong className="text-[#302435] tabular-nums">
                    {formatMoney(
                      spendingLeaks.subscriptionsTotal,
                      currency,
                      hideBalances,
                    )}
                  </strong>
                  .
                </p>
              )}
              {spendingLeaks.topCategory &&
                spendingLeaks.topCategoryPctOfIncome > 0 && (
                  <p className="text-xs text-[#7A6783]">
                    {spendingLeaks.topCategory} representa el{' '}
                    {spendingLeaks.topCategoryPctOfIncome}% de tu sueldo mensual.
                  </p>
                )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Manual Add Form */}
      {showAddForm && (
        <form onSubmit={handleManualSubmit} className="monei-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[15px] font-bold text-[#302435]">
              Anotar movimiento
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[13px] font-semibold text-[#7A6783]"
            >
              Cancelar
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Comercio o descripción
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Cafetería, Supermercado, Spotify"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white focus:outline-none focus:border-[#BA91DC]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  Monto ({currency})
                </label>
                <input
                  type="number"
                  required
                  min="0.1"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white tabular-nums focus:outline-none focus:border-[#BA91DC]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2.5 text-[13px] rounded-[13px] border border-[#EEE2F0] bg-white focus:outline-none focus:border-[#BA91DC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-2.5 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  Tipo
                </label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as MovementKind)}
                  className="w-full px-2.5 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
                >
                  <option value="gasto">Gasto normal</option>
                  <option value="suscripcion">Suscripción</option>
                  <option value="cuota">Cuota</option>
                  <option value="transferencia_propia">Cuenta propia</option>
                  <option value="ingreso">Ingreso</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Frecuencia
              </label>
              <select
                value={recurrence}
                onChange={(e) =>
                  setRecurrence(e.target.value as MovementRecurrence)
                }
                className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
              >
                <option value="espontaneo">Compra espontánea</option>
                <option value="variable">Variable</option>
                <option value="fijo">Fijo mensual</option>
                <option value="recurrente">Recurrente</option>
              </select>
            </div>
          </div>

          <button type="submit" className="monei-btn-primary w-full min-h-[46px] py-3 text-sm">
            Guardar movimiento
          </button>
        </form>
      )}

      {/* Monei Smart Review Queue */}
      {reviewQueue.length > 0 && (
        <section className="rounded-[22px] bg-[#FFF9EE] border border-[#F2DCB0] p-4 space-y-3 shadow-[0_6px_18px_rgba(180,125,24,0.08)]">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#B47D18] shrink-0" />
            <h2 className="font-display text-[15px] font-bold text-[#4B3610]">
              Revisión suave con Monei · {reviewQueue.length}
            </h2>
          </div>
          <p className="text-[13px] text-[#6B501D] leading-relaxed">
            Cuando Monei duda si un correo es gasto o transferencia propia, te pregunta y recuerda tu respuesta.
          </p>

          <div className="space-y-2.5">
            {reviewQueue.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-[#F0DFBE] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#302435] truncate">
                      {item.merchant}
                    </p>
                    <p className="text-xs text-[#7A6783] truncate">
                      {formatShortDate(item.date)} · {item.emailSubject || 'Gmail'}
                    </p>
                  </div>
                  <span className="text-[15px] font-extrabold text-[#302435] tabular-nums shrink-0">
                    {formatMoney(item.amount, currency, hideBalances)}
                  </span>
                </div>

                {item.moneiQuestion && (
                  <p className="text-[13px] text-[#594218] bg-[#FFF7E6] p-3 rounded-xl">
                    “{item.moneiQuestion}”
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onReclassifyMovement(
                        item.id,
                        {
                          kind: 'gasto',
                          category: item.category,
                          recurrence: 'variable',
                        },
                        true,
                      )
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-[#F4ECF9] text-[#4C2F7D] text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Confirmar como gasto</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onReclassifyMovement(
                          item.id,
                          {
                            kind: 'transferencia_propia',
                            category: 'Otros',
                            recurrence: 'variable',
                          },
                          true,
                        )
                      }
                      className="py-2 px-2.5 rounded-xl bg-[#ECF7F2] text-[#1F6A4A] text-xs font-bold"
                    >
                      Cuenta propia
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onReclassifyMovement(
                          item.id,
                          {
                            kind: 'suscripcion',
                            category: 'Suscripciones',
                            recurrence: 'recurrente',
                          },
                          true,
                        )
                      }
                      className="py-2 px-2.5 rounded-xl bg-[#F5F1FC] text-[#5B4485] text-xs font-bold"
                    >
                      Es suscripción
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Movements Feed */}
      <div className="monei-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] font-bold text-[#302435]">
            Detalle de movimientos
          </h2>
          {learnedRules.length > 0 && (
            <span className="text-xs text-[#7A6783]">
              {learnedRules.length} reglas
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F5EBF8] rounded-xl overflow-x-auto">
          {(
            [
              ['todos', 'Todos'],
              ['gastos', 'Gastos'],
              ['fijos', 'Fijos'],
              ['cuotas', 'Cuotas'],
              ['propias', 'Propias'],
            ] as Array<[FilterMode, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-white text-[#302435] shadow-sm'
                  : 'text-[#7A6783]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredMovements.length === 0 ? (
          <div className="py-6 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#302435]">
              No hay movimientos en esta vista todavía
            </p>
            <p className="text-[13px] text-[#7A6783] leading-relaxed">
              Conecta tu Gmail para detectar compras reales o toca “Anotar gasto”.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F2EAF3]">
            {filteredMovements.map((m) => (
              <li key={m.id} className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F7E7F5] text-[#8A62BE] flex items-center justify-center shrink-0 mt-0.5">
                      <CategoryIcon category={m.category} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#302435] truncate">
                        {m.merchant}
                      </p>
                      <p className="text-xs text-[#7A6783] truncate">
                        {m.category} · {formatShortDate(m.date)} ·{' '}
                        {kindLabel(m.kind)}
                        {m.installmentInfo
                          ? ` (${m.installmentInfo.current}/${m.installmentInfo.total})`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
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

                    <button
                      type="button"
                      onClick={() =>
                        setEditingId(editingId === m.id ? null : m.id)
                      }
                      className="text-xs font-bold text-[#8A62BE] px-1.5 py-1"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMovement(m.id)}
                      aria-label={`Eliminar ${m.merchant}`}
                      className="p-1.5 text-[#9B88AE] hover:text-[#B84A6A]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {editingId === m.id && (
                  <div className="p-3 rounded-2xl bg-[#FAF6FD] border border-[#E7DAF4] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#76528E]">
                        Enseñar a Monei:
                      </span>
                      <select
                        aria-label="Cambiar categoría"
                        value={m.category}
                        onChange={(e) => {
                          onReclassifyMovement(
                            m.id,
                            {
                              kind: m.kind,
                              category: e.target.value as ExpenseCategory,
                              recurrence: m.recurrence,
                            },
                            true,
                          );
                          setEditingId(null);
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#D9C7EB] bg-white"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onReclassifyMovement(
                          m.id,
                          {
                            kind:
                              m.kind === 'transferencia_propia'
                                ? 'gasto'
                                : 'transferencia_propia',
                            category: m.category,
                            recurrence: m.recurrence,
                          },
                          true,
                        );
                        setEditingId(null);
                      }}
                      className="w-full py-2 px-3 text-xs font-bold rounded-lg bg-white border border-[#D9C7EB] text-[#4D3B63]"
                    >
                      {m.kind === 'transferencia_propia'
                        ? 'Marcar como gasto real'
                        : 'Marcar como transferencia propia'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
