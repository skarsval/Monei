import React, { useState } from 'react';
import {
  ArrowLeft,
  Heart,
  PauseCircle,
  Plane,
  PlayCircle,
  Plus,
} from 'lucide-react';
import type { CurrencyCode, PurchaseGoal, SavingsEntry } from '../types/monei';
import { formatMoney, formatShortDate } from '../lib/format';

interface AhorrosViewProps {
  currency: CurrencyCode;
  hideBalances: boolean;
  totalSavings: number;
  monthlySavingsGoal: number;
  monthlySavingCapacity: number;
  savingsPausedThisMonth: boolean;
  savingsHistory: SavingsEntry[];
  savingsGoals: PurchaseGoal[];
  onBackToInicio: () => void;
  onAddSavings: (amount: number, note: string) => void;
  onUpdateMonthlySavingsGoal: (goal: number) => void;
  onTogglePauseSavings: () => void;
}

export const AhorrosView: React.FC<AhorrosViewProps> = ({
  currency,
  hideBalances,
  totalSavings,
  monthlySavingsGoal,
  monthlySavingCapacity,
  savingsPausedThisMonth,
  savingsHistory,
  savingsGoals,
  onBackToInicio,
  onAddSavings,
  onUpdateMonthlySavingsGoal,
  onTogglePauseSavings,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(monthlySavingsGoal));

  const progressPct =
    monthlySavingsGoal > 0
      ? Math.min(100, Math.round((totalSavings / monthlySavingsGoal) * 100))
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountInput);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onAddSavings(
      Number(numeric.toFixed(2)),
      noteInput.trim() || 'Aporte a mi colchoncito',
    );
    setAmountInput('');
    setNoteInput('');
  };

  return (
    <div className="space-y-3.5">
      <button
        type="button"
        onClick={onBackToInicio}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#76528E] px-1 py-1"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Volver a Inicio</span>
      </button>

      {/* Main Savings Progress Card */}
      <div className="monei-card space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs tracking-[1.2px] uppercase text-[#8D7C91] font-extrabold">
              Total ahorrado
            </p>
            <p className="mt-1 font-display text-[32px] leading-tight font-extrabold tracking-tight text-[#302435] tabular-nums">
              {formatMoney(totalSavings, currency, hideBalances)}
            </p>
          </div>
          <span className="text-sm font-extrabold text-[#302435] tabular-nums pt-1">
            {progressPct}%
          </span>
        </div>

        <div className="monei-progress-track">
          <div
            className="monei-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#7A6783]">
          <span>
            Meta:{' '}
            {editingTarget ? (
              <span className="inline-flex items-center gap-1.5 ml-1">
                <input
                  type="number"
                  min="50"
                  value={targetDraft}
                  onChange={(e) => setTargetDraft(e.target.value)}
                  className="w-24 px-2.5 py-1 rounded-lg border border-[#D6C1EA] bg-white text-sm text-[#302435] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = Number(targetDraft);
                    if (Number.isFinite(val) && val > 0) {
                      onUpdateMonthlySavingsGoal(val);
                    }
                    setEditingTarget(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#A982D4] text-white text-xs font-bold"
                >
                  OK
                </button>
              </span>
            ) : (
              <>
                <strong className="text-[#302435] tabular-nums">
                  {formatMoney(monthlySavingsGoal, currency, hideBalances)}
                </strong>{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTargetDraft(String(monthlySavingsGoal));
                    setEditingTarget(true);
                  }}
                  className="text-[#8E5BC2] font-bold ml-1"
                >
                  Cambiar
                </button>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={onTogglePauseSavings}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
              savingsPausedThisMonth
                ? 'bg-[#EAF6F0] text-[#22684B]'
                : 'bg-[#F8EFFB] text-[#785D83]'
            }`}
          >
            {savingsPausedThisMonth ? (
              <>
                <PlayCircle className="w-4 h-4" />
                <span>Retomar</span>
              </>
            ) : (
              <>
                <PauseCircle className="w-4 h-4" />
                <span>Pausar sin culpa</span>
              </>
            )}
          </button>
        </div>

        {savingsPausedThisMonth && (
          <div className="p-3.5 rounded-2xl bg-[#FFF4F8] border border-[#F6D5E1] flex items-start gap-2.5">
            <Heart className="w-4 h-4 text-[#D85A7F] shrink-0 mt-0.5" />
            <p className="text-[13px] text-[#593342] leading-relaxed">
              <strong>Está bien, bonita. Mañana es otra oportunidad. ♡</strong>{' '}
              Pausar este mes no borra nada de lo que lograste ni quita objetos de tu casita.
            </p>
          </div>
        )}

        <div className="pt-2.5 border-t border-[#F2EAF3] flex items-center justify-between gap-2 text-[13px]">
          <span className="text-[#7A6783]">Capacidad este mes:</span>
          <span className="font-bold text-[#302435] tabular-nums">
            {monthlySavingCapacity > 0
              ? `Hasta ${formatMoney(monthlySavingCapacity, currency, hideBalances)}`
              : 'Mes ajustado, sin presiones'}
          </span>
        </div>
      </div>

      {/* Goal Preview Row */}
      {savingsGoals.length > 0 && (
        <div className="monei-card space-y-3">
          {savingsGoals.slice(0, 2).map((goal) => {
            const pct = Math.min(
              100,
              Math.round((goal.savedAmount / goal.targetAmount) * 100),
            );
            return (
              <div key={goal.id} className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-[#F7E7F5] text-[#8A62BE] flex items-center justify-center shrink-0">
                  <Plane className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <b className="block text-sm font-bold text-[#302435] truncate">
                    {goal.title}
                  </b>
                  <small className="block text-xs text-[#7A6783] tabular-nums">
                    {formatMoney(goal.savedAmount, currency, hideBalances)} /{' '}
                    {formatMoney(goal.targetAmount, currency, hideBalances)}
                  </small>
                  <div className="monei-progress-track mt-1.5">
                    <div
                      className="monei-progress-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add to Savings Form */}
      <form onSubmit={handleSubmit} className="monei-card space-y-3">
        <h2 className="font-display text-[15px] font-bold text-[#302435]">
          Sumar a mis ahorros
        </h2>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="number"
            required
            min="1"
            step="0.01"
            placeholder={`Monto (${currency})`}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="col-span-1 px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white tabular-nums focus:outline-none focus:border-[#BA91DC]"
          />
          <input
            type="text"
            placeholder="Notita cariñosa (opcional)"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            className="col-span-2 px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white focus:outline-none focus:border-[#BA91DC]"
          />
        </div>
        <button
          type="submit"
          className="monei-btn-primary w-full min-h-[46px] py-2.5 px-4 text-sm inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Guardar en mi colchoncito</span>
        </button>
      </form>

      {/* Savings Log */}
      <div className="monei-card space-y-2.5">
        <h2 className="font-display text-[15px] font-bold text-[#302435]">
          Historial de ahorros
        </h2>
        {savingsHistory.length === 0 ? (
          <p className="text-[13px] text-[#7A6783] py-2">
            Cada pequeño aporte cuenta, aunque sea poquito.
          </p>
        ) : (
          <ul className="divide-y divide-[#F2EAF3]">
            {savingsHistory.map((entry) => (
              <li
                key={entry.id}
                className="py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#302435] truncate">
                    {entry.note}
                  </p>
                  <p className="text-xs text-[#7A6783]">
                    {formatShortDate(entry.date)}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-[#2D7A59] tabular-nums shrink-0">
                  +{formatMoney(entry.amount, currency, hideBalances)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
