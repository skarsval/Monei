import React, { useState } from 'react';
import {
  Calculator,
  Gift,
  Home,
  Laptop,
  Pause,
  Plane,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { CurrencyCode, PurchaseGoal } from '../types/monei';
import { formatMoney } from '../lib/format';
import { safeReadJson } from '../lib/gmailClient';

interface MetasViewProps {
  currency: CurrencyCode;
  hideBalances: boolean;
  goals: PurchaseGoal[];
  monthlyAvailableMargin: number;
  onAddGoal: (goal: Omit<PurchaseGoal, 'id'>) => void;
  onContributeGoal: (id: string, amount: number) => void;
  onTogglePauseGoal: (id: string) => void;
}

function GoalIcon({ iconKey }: { iconKey: PurchaseGoal['iconKey'] }) {
  switch (iconKey) {
    case 'laptop':
      return <Laptop className="w-4 h-4" />;
    case 'plane':
      return <Plane className="w-4 h-4" />;
    case 'home':
      return <Home className="w-4 h-4" />;
    case 'gift':
      return <Gift className="w-4 h-4" />;
    default:
      return <Sparkles className="w-4 h-4" />;
  }
}

export const MetasView: React.FC<MetasViewProps> = ({
  currency,
  hideBalances,
  goals,
  monthlyAvailableMargin,
  onAddGoal,
  onContributeGoal,
  onTogglePauseGoal,
}) => {
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newMonths, setNewMonths] = useState('10');
  const [newIcon, setNewIcon] = useState<PurchaseGoal['iconKey']>('laptop');

  const [contributingId, setContributingId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState('');

  // Purchase & Installment Calculator state
  const [calcTitle, setCalcTitle] = useState(
    goals[0]?.title || 'Mi próxima laptop',
  );
  const [calcPrice, setCalcPrice] = useState(
    String(goals[0]?.targetAmount || 6000),
  );
  const [calcCuotas, setCalcCuotas] = useState(12);
  const [interestFree, setInterestFree] = useState(true);
  const [monthlyRatePct, setMonthlyRatePct] = useState(2.5);
  const [moneiAdvice, setMoneiAdvice] = useState<string | null>(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  const numericPrice = Math.max(0, Number(calcPrice) || 0);
  const gentleMonthly = numericPrice / 12;
  const fasterMonthly = numericPrice / 8;

  const installmentMonthly = (() => {
    if (numericPrice <= 0 || calcCuotas <= 0) return 0;
    if (interestFree || monthlyRatePct <= 0) {
      return numericPrice / calcCuotas;
    }
    const r = monthlyRatePct / 100;
    return (numericPrice * r) / (1 - Math.pow(1 + r, -calcCuotas));
  })();

  const totalFinanced = installmentMonthly * calcCuotas;
  const interestCost = Math.max(0, totalFinanced - numericPrice);

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(newTarget);
    const months = Math.max(1, Number(newMonths) || 6);
    if (!newTitle.trim() || !Number.isFinite(target) || target <= 0) return;

    onAddGoal({
      title: newTitle.trim(),
      targetAmount: Number(target.toFixed(2)),
      savedAmount: 0,
      targetMonths: months,
      paused: false,
      iconKey: newIcon,
    });
    setNewTitle('');
    setNewTarget('');
    setShowNewGoal(false);
  };

  const handleAskMonei = async () => {
    if (numericPrice <= 0) return;
    setLoadingAdvice(true);
    setAdviceError(null);
    try {
      const res = await fetch('/api/goals/evaluate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: calcTitle || 'Tu meta de compra',
          targetAmount: numericPrice,
          monthlyAvailable: Math.max(0, Math.round(monthlyAvailableMargin)),
          installmentMonths: calcCuotas,
          interestRateMonthly: interestFree ? 0 : monthlyRatePct,
          currencySymbol:
            currency === 'PEN' ? 'S/' : currency === 'EUR' ? '€' : '$',
        }),
      });
      const parsed = await safeReadJson<{ advice?: string; error?: string }>(res);
      if (parsed.isHtml || !res.ok || !parsed.data) {
        throw new Error(
          parsed.data?.error ||
            parsed.textError ||
            'No se pudo consultar a Monei.',
        );
      }
      setMoneiAdvice(parsed.data.advice || null);
    } catch (err: unknown) {
      setAdviceError((err as Error).message);
    } finally {
      setLoadingAdvice(false);
    }
  };

  const activeCount = goals.filter((g) => !g.paused).length;

  return (
    <div className="space-y-3.5">
      {/* Section Title + Add Button */}
      <div className="flex items-center justify-between px-0.5 gap-2">
        <div>
          <h2 className="font-display text-[17px] font-bold tracking-tight text-[#302435]">
            Mis metas activas · {activeCount}
          </h2>
          <p className="text-[13px] text-[#7A6783]">
            Avanza a tu ritmo, puedes pausar cuando necesites.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewGoal((p) => !p)}
          className="monei-btn-soft px-3.5 py-2 text-[13px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showNewGoal ? 'Cerrar' : 'Nueva'}</span>
        </button>
      </div>

      {showNewGoal && (
        <form onSubmit={handleCreateGoal} className="monei-card space-y-3">
          <h3 className="font-display text-[15px] font-bold text-[#302435]">
            Crear nueva meta
          </h3>
          <div>
            <label className="block text-xs font-bold text-[#6E5B77] mb-1">
              ¿Qué deseas conseguir?
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Mi próxima laptop"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Precio ({currency})
              </label>
              <input
                type="number"
                required
                min="1"
                step="1"
                placeholder="6000"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Plazo (meses)
              </label>
              <input
                type="number"
                min="1"
                max="60"
                value={newMonths}
                onChange={(e) => setNewMonths(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6E5B77] mb-1">
              Ícono
            </label>
            <select
              value={newIcon}
              onChange={(e) =>
                setNewIcon(e.target.value as PurchaseGoal['iconKey'])
              }
              className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
            >
              <option value="laptop">Tecnología / Laptop</option>
              <option value="plane">Viaje</option>
              <option value="home">Hogar</option>
              <option value="gift">Regalo / Gusto</option>
              <option value="sparkle">Otro sueño</option>
            </select>
          </div>

          <button type="submit" className="monei-btn-primary w-full min-h-[46px] py-2.5 text-sm">
            Guardar meta
          </button>
        </form>
      )}

      {/* Goals Cards */}
      <div className="space-y-3">
        {goals.map((goal) => {
          const pct = Math.min(
            100,
            Math.round((goal.savedAmount / goal.targetAmount) * 100),
          );
          const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
          const perMonth = remaining / Math.max(1, goal.targetMonths);

          return (
            <div
              key={goal.id}
              className={`rounded-[20px] p-4 border border-white bg-white/85 shadow-[0_6px_18px_rgba(105,72,119,0.08)] space-y-3 ${
                goal.paused ? 'opacity-75' : ''
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-[#F7E7F5] text-[#8A62BE] flex items-center justify-center shrink-0">
                  <GoalIcon iconKey={goal.iconKey} />
                </div>
                <div className="flex-1 min-w-0">
                  <b className="block text-sm font-bold text-[#302435] truncate">
                    {goal.title}
                    {goal.paused ? ' · Pausada' : ''}
                  </b>
                  <small className="block text-xs text-[#7A6783] tabular-nums truncate mt-0.5">
                    {formatMoney(goal.savedAmount, currency, hideBalances)} /{' '}
                    {formatMoney(goal.targetAmount, currency, hideBalances)} ·{' '}
                    {formatMoney(perMonth, currency, hideBalances)}/mes
                  </small>
                </div>
                <span className="text-[13px] font-extrabold text-[#302435] tabular-nums shrink-0">
                  {pct}%
                </span>
              </div>

              <div className="monei-progress-track">
                <div
                  className="monei-progress-fill"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setContributingId(
                        contributingId === goal.id ? null : goal.id,
                      );
                      setContribAmount('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#F5E7F6] text-[#6B4887] text-xs font-bold"
                  >
                    Aportar
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCalcTitle(goal.title);
                      setCalcPrice(String(goal.targetAmount));
                      setMoneiAdvice(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#EEE2F0] text-[#785D83] text-xs font-bold"
                  >
                    Simular
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onTogglePauseGoal(goal.id)}
                  className="text-xs font-bold text-[#7A6783] inline-flex items-center gap-1 py-1"
                >
                  {goal.paused ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Retomar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>
              </div>

              {contributingId === goal.id && (
                <div className="pt-2.5 border-t border-[#F2EAF3] flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="Monto a sumar"
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm rounded-xl border border-[#EEE2F0] bg-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(contribAmount);
                      if (Number.isFinite(val) && val > 0) {
                        onContributeGoal(goal.id, val);
                        setContributingId(null);
                      }
                    }}
                    className="monei-btn-primary px-4 py-2 text-[13px]"
                  >
                    Sumar
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Purchase & Installment Evaluator Card */}
      <section className="monei-card space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[14px] bg-[#F2E9FB] text-[#8A62BE] flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-[15px] font-bold text-[#302435]">
              Calculadora de compras y cuotas
            </h2>
            <p className="text-xs text-[#7A6783] leading-snug mt-0.5">
              Margen libre actual:{' '}
              <strong className="text-[#302435] tabular-nums">
                {formatMoney(
                  Math.max(0, monthlyAvailableMargin),
                  currency,
                  hideBalances,
                )}
                /mes
              </strong>
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block text-xs font-bold text-[#6E5B77] mb-1">
              ¿Qué quieres comprar?
            </label>
            <input
              type="text"
              value={calcTitle}
              onChange={(e) => setCalcTitle(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Precio ({currency})
              </label>
              <input
                type="number"
                min="1"
                value={calcPrice}
                onChange={(e) => setCalcPrice(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                Cuotas a comparar
              </label>
              <select
                value={calcCuotas}
                onChange={(e) => setCalcCuotas(Number(e.target.value))}
                className="w-full px-2.5 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
              >
                <option value={3}>3 cuotas</option>
                <option value={6}>6 cuotas</option>
                <option value={12}>12 cuotas</option>
                <option value={18}>18 cuotas</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5D4969] pt-0.5">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={interestFree}
                onChange={(e) => setInterestFree(e.target.checked)}
                className="accent-[#A982D4] w-4 h-4"
              />
              <span>Sin intereses (0%)</span>
            </label>

            {!interestFree && (
              <label className="inline-flex items-center gap-1.5 font-semibold">
                <span>Tasa mensual %:</span>
                <input
                  type="number"
                  min="0"
                  max="15"
                  step="0.1"
                  value={monthlyRatePct}
                  onChange={(e) => setMonthlyRatePct(Number(e.target.value))}
                  className="w-16 px-2 py-1 rounded-lg border border-[#EEE2F0] bg-white tabular-nums text-sm"
                />
              </label>
            )}
          </div>
        </div>

        {/* Comparison Scenarios */}
        <div className="space-y-2">
          <div className="p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#E8DDF3] flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-[#76528E]">
                Ahorro tranquilo · 12 meses
              </p>
              <p className="text-xs text-[#7A6783]">
                {monthlyAvailableMargin >= gentleMonthly
                  ? 'Cabe cómodo en tu presupuesto.'
                  : 'Supera tu margen libre actual.'}
              </p>
            </div>
            <span className="text-[13.5px] font-extrabold text-[#302435] tabular-nums whitespace-nowrap">
              {formatMoney(gentleMonthly, currency, hideBalances)}/mes
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#E8DDF3] flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-[#76528E]">
                Ahorro ágil · 8 meses
              </p>
              <p className="text-xs text-[#7A6783]">
                {monthlyAvailableMargin >= fasterMonthly
                  ? 'Llegas antes sin deudas.'
                  : 'Requeriría ajustar gastos.'}
              </p>
            </div>
            <span className="text-[13.5px] font-extrabold text-[#302435] tabular-nums whitespace-nowrap">
              {formatMoney(fasterMonthly, currency, hideBalances)}/mes
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FFF6FA] border border-[#F3D8E6] flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-[#9C4C6F]">
                En {calcCuotas} cuotas {interestFree ? 'sin intereses' : 'con interés'}
              </p>
              <p className="text-xs text-[#7A5E6E] tabular-nums">
                {interestFree
                  ? 'Mismo precio, compromiso fijo mensual.'
                  : `+${formatMoney(interestCost, currency, hideBalances)} en intereses.`}
              </p>
            </div>
            <span className="text-[13.5px] font-extrabold text-[#302435] tabular-nums whitespace-nowrap">
              {formatMoney(installmentMonthly, currency, hideBalances)}/mes
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAskMonei}
          disabled={loadingAdvice || numericPrice <= 0}
          className="monei-btn-primary w-full min-h-[46px] py-2.5 px-4 text-sm inline-flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4" />
          <span>
            {loadingAdvice
              ? 'Monei está haciendo cuentas...'
              : 'Pedir opinión cariñosa a Monei'}
          </span>
        </button>

        {adviceError && (
          <p className="text-xs text-[#9D2E4B]">{adviceError}</p>
        )}

        {moneiAdvice && (
          <div className="p-3.5 rounded-2xl bg-[#F9F4FD] border border-[#E5D7F4] text-[13px] text-[#302435] leading-relaxed">
            {moneiAdvice}
          </div>
        )}
      </section>
    </div>
  );
};
