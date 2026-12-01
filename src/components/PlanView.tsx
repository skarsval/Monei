import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CurrencyCode,
  FixedCommitment,
  ImportantDate,
  Movement,
  PayFrequency,
} from '../types/monei';
import { formatMoney, formatShortDate } from '../lib/format';

interface PlanViewProps {
  currency: CurrencyCode;
  hideBalances: boolean;
  monthlyIncome: number;
  detectedExtraIncome: number;
  payFrequency: PayFrequency;
  payDay: number;
  payDate: string;
  commitments: FixedCommitment[];
  importantDates: ImportantDate[];
  gmailMovements: Movement[];
  onUpdateSalary: (
    income: number,
    frequency: PayFrequency,
    payDay: number,
    payDate: string,
  ) => void;
  onToggleCommitmentPaid: (id: string) => void;
  onAddCommitment: (c: Omit<FixedCommitment, 'id'>) => void;
  onDeleteCommitment: (id: string) => void;
  onAddImportantDate: (d: Omit<ImportantDate, 'id'>) => void;
  onDeleteImportantDate: (id: string) => void;
}

const MONTHS = ['Oct 2026', 'Nov 2026', 'Dic 2026', 'Ene 2027', 'Feb 2027'];

export const PlanView: React.FC<PlanViewProps> = ({
  currency,
  hideBalances,
  monthlyIncome,
  detectedExtraIncome,
  payFrequency,
  payDay,
  payDate,
  commitments,
  importantDates,
  gmailMovements,
  onUpdateSalary,
  onToggleCommitmentPaid,
  onAddCommitment,
  onDeleteCommitment,
  onAddImportantDate,
  onDeleteImportantDate,
}) => {
  const [monthIdx, setMonthIdx] = useState(1);
  const [editingSalary, setEditingSalary] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState(String(monthlyIncome));
  const [freqDraft, setFreqDraft] = useState<PayFrequency>(payFrequency);
  const [payDateDraft, setPayDateDraft] = useState(payDate);

  const [showAddCommitment, setShowAddCommitment] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cAmount, setCAmount] = useState('');
  const [cDay, setCDay] = useState('15');
  const [cKind, setCKind] = useState<FixedCommitment['kind']>('fijo');

  const [showAddDate, setShowAddDate] = useState(false);
  const [dTitle, setDTitle] = useState('');
  const [dDate, setDDate] = useState('2026-12-10');
  const [dNote, setDNote] = useState('');

  const totalCommitments = useMemo(
    () => commitments.reduce((sum, c) => sum + c.amount, 0),
    [commitments],
  );

  const totalMonthIncome = monthlyIncome + detectedExtraIncome;
  const freeAfterFixed = totalMonthIncome - totalCommitments;

  const suggestedFromGmail = useMemo(() => {
    const existingNames = new Set(commitments.map((c) => c.title.toLowerCase()));
    return gmailMovements
      .filter(
        (m) =>
          (m.kind === 'suscripcion' ||
            m.kind === 'cuota' ||
            m.recurrence === 'recurrente' ||
            m.recurrence === 'fijo') &&
          !existingNames.has(m.merchant.toLowerCase()),
      )
      .slice(0, 3);
  }, [gmailMovements, commitments]);

  const handleSaveSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(salaryDraft);
    const parsedDate = new Date(`${payDateDraft}T00:00:00`);
    const day = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.getDate()
      : payDay;
    if (!Number.isFinite(numeric) || numeric < 0) return;
    onUpdateSalary(
      Number(numeric.toFixed(2)),
      freqDraft,
      day,
      payDateDraft || payDate,
    );
    setEditingSalary(false);
  };

  const handleCreateCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(cAmount);
    if (!cTitle.trim() || !Number.isFinite(val) || val <= 0) return;
    onAddCommitment({
      title: cTitle.trim(),
      amount: Number(val.toFixed(2)),
      dueDay: Math.min(31, Math.max(1, Number(cDay) || 1)),
      kind: cKind,
      paidThisMonth: false,
      source: 'manual',
    });
    setCTitle('');
    setCAmount('');
    setShowAddCommitment(false);
  };

  const handleCreateDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTitle.trim() || !dDate) return;
    onAddImportantDate({
      title: dTitle.trim(),
      date: dDate,
      note: dNote.trim() || undefined,
    });
    setDTitle('');
    setDNote('');
    setShowAddDate(false);
  };

  const frequencyLabel =
    payFrequency === 'quincenal'
      ? 'Quincenal'
      : payFrequency === 'variable'
        ? 'Ingreso variable'
        : 'Mensual';

  return (
    <div className="space-y-3.5">
      {/* Dedicated Salary / Income Section */}
      <div className="monei-card space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-[14px] bg-[#ECF7F2] text-[#2D7A59] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-[15px] font-bold text-[#302435]">
                Mi sueldo e ingresos
              </h2>
              <p className="text-xs text-[#7A6783]">
                {frequencyLabel} · Te pagan el{' '}
                {payDate ? formatShortDate(payDate) : `día ${payDay}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSalaryDraft(String(monthlyIncome));
              setFreqDraft(payFrequency);
              setPayDateDraft(payDate);
              setEditingSalary((p) => !p);
            }}
            className="text-[13px] font-bold text-[#8E5BC2] shrink-0 py-1"
          >
            {editingSalary ? 'Cancelar' : 'Cambiar sueldo'}
          </button>
        </div>

        {!editingSalary ? (
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-[26px] font-extrabold text-[#302435] tabular-nums">
                {formatMoney(monthlyIncome, currency, hideBalances)}
                <span className="text-[13px] font-semibold text-[#7A6783] ml-1">
                  / mes
                </span>
              </p>
              {detectedExtraIncome > 0 && (
                <span className="text-xs font-bold text-[#2D7A59] tabular-nums">
                  +{formatMoney(detectedExtraIncome, currency, hideBalances)} extra
                </span>
              )}
            </div>

            <div className="p-3 rounded-2xl bg-[#FAF6FD] border border-[#EDE2F5] flex items-center justify-between gap-2 text-[13px]">
              <span className="text-[#6E5B77]">
                Tras tus pagos fijos te quedan:
              </span>
              <strong
                className={`font-extrabold tabular-nums ${
                  freeAfterFixed < 0 ? 'text-[#B84A6A]' : 'text-[#302435]'
                }`}
              >
                {formatMoney(freeAfterFixed, currency, hideBalances)}
              </strong>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveSalary}
            className="p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#E5D6F2] space-y-3"
          >
            <div>
              <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                ¿Cuánto recibes al mes en total? ({currency})
              </label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={salaryDraft}
                onChange={(e) => setSalaryDraft(e.target.value)}
                className="w-full px-3 py-2.5 text-[15px] rounded-xl border border-[#EEE2F0] bg-white tabular-nums font-bold text-[#302435]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  ¿Cómo cobras?
                </label>
                <select
                  value={freqDraft}
                  onChange={(e) => setFreqDraft(e.target.value as PayFrequency)}
                  className="w-full px-2.5 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white"
                >
                  <option value="mensual">Mensual</option>
                  <option value="quincenal">Quincenal</option>
                  <option value="variable">Variable / independiente</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6E5B77] mb-1">
                  ¿En qué fecha te pagan?
                </label>
                <input
                  type="date"
                  value={payDateDraft}
                  onChange={(e) => setPayDateDraft(e.target.value)}
                  className="w-full px-2.5 py-2.5 text-[13px] rounded-xl border border-[#EEE2F0] bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              className="monei-btn-primary w-full min-h-[46px] py-2.5 text-sm"
            >
              Guardar mi sueldo
            </button>
          </form>
        )}
      </div>

      {/* Month Switcher Card */}
      <div className="monei-card space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-[15px] font-bold text-[#302435]">
            Este mes
          </span>
          <div className="flex items-center gap-2 text-[13px] font-bold text-[#6E5B77]">
            <button
              type="button"
              onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
              disabled={monthIdx === 0}
              aria-label="Mes anterior"
              className="w-8 h-8 rounded-full bg-[#F5EAFA] flex items-center justify-center disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="whitespace-nowrap">{MONTHS[monthIdx]}</span>
            <button
              type="button"
              onClick={() =>
                setMonthIdx((i) => Math.min(MONTHS.length - 1, i + 1))
              }
              disabled={monthIdx === MONTHS.length - 1}
              aria-label="Mes siguiente"
              className="w-8 h-8 rounded-full bg-[#F5EAFA] flex items-center justify-center disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[#F2EAF3]">
          <div>
            <p className="text-xs text-[#7A6783]">Total en pagos fijos</p>
            <p className="font-display text-[26px] font-extrabold text-[#302435] tabular-nums">
              {formatMoney(totalCommitments, currency, hideBalances)}
            </p>
            <p className="text-xs text-[#7A6783]">
              {commitments.filter((c) => c.paidThisMonth).length} de{' '}
              {commitments.length} pagos cubiertos
            </p>
          </div>
        </div>
      </div>

      {/* Gmail Recurring Suggestions */}
      {suggestedFromGmail.length > 0 && (
        <div className="rounded-[22px] bg-[#FAF5FE] border border-[#E3D1F6] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#5C3D8C]">
            <Sparkles className="w-4 h-4 text-[#A982D4]" />
            <span>Detectados en tu Gmail para tu plan</span>
          </div>
          <div className="space-y-2">
            {suggestedFromGmail.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-[#EAE0F6] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#302435] truncate">
                    {m.merchant}
                  </p>
                  <p className="text-xs text-[#7A6783] tabular-nums">
                    {formatMoney(m.amount, currency, hideBalances)} ·{' '}
                    {m.kind === 'cuota' ? 'Cuota' : 'Suscripción'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAddCommitment({
                      title: m.merchant,
                      amount: m.amount,
                      dueDay: Number(m.date.slice(8, 10)) || 15,
                      kind: m.kind === 'cuota' ? 'cuota' : 'suscripcion',
                      paidThisMonth: true,
                      source: 'gmail',
                    })
                  }
                  className="monei-btn-primary px-3.5 py-2 text-xs whitespace-nowrap shrink-0"
                >
                  Sumar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fixed Payments, Subscriptions & Installments */}
      <div className="monei-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] font-bold text-[#302435]">
            Pagos fijos y cuotas · {commitments.length}
          </h2>
          <button
            type="button"
            onClick={() => setShowAddCommitment((p) => !p)}
            className="text-[13px] font-bold text-[#C2769B] inline-flex items-center gap-1 whitespace-nowrap py-1"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddCommitment ? 'Cerrar' : 'Agregar'}</span>
          </button>
        </div>

        {showAddCommitment && (
          <form
            onSubmit={handleCreateCommitment}
            className="p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#E5D6F2] space-y-2.5"
          >
            <input
              type="text"
              required
              placeholder="Nombre (ej. Gimnasio)"
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                min="1"
                step="0.01"
                placeholder="Monto"
                value={cAmount}
                onChange={(e) => setCAmount(e.target.value)}
                className="px-2.5 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white tabular-nums"
              />
              <select
                value={cKind}
                onChange={(e) =>
                  setCKind(e.target.value as FixedCommitment['kind'])
                }
                className="px-2 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white"
              >
                <option value="fijo">Fijo</option>
                <option value="suscripcion">Suscripción</option>
                <option value="cuota">Cuota</option>
              </select>
              <input
                type="number"
                min="1"
                max="31"
                value={cDay}
                onChange={(e) => setCDay(e.target.value)}
                placeholder="Día"
                className="px-2.5 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white tabular-nums"
              />
            </div>
            <button type="submit" className="monei-btn-primary w-full min-h-[44px] py-2.5 text-sm">
              Guardar en mi plan
            </button>
          </form>
        )}

        <ul className="divide-y divide-[#F2EAF3]">
          {commitments.map((item) => (
            <li
              key={item.id}
              className="py-3 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => onToggleCommitmentPaid(item.id)}
                className="flex items-center gap-2.5 text-left min-w-0 flex-1"
              >
                {item.paidThisMonth ? (
                  <CheckCircle2 className="w-5 h-5 text-[#2D7A59] shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-[#B6A3C9] shrink-0" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-bold truncate ${
                      item.paidThisMonth
                        ? 'text-[#7A6783] line-through'
                        : 'text-[#302435]'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-xs text-[#7A6783]">
                    Día {item.dueDay} ·{' '}
                    {item.kind === 'suscripcion'
                      ? 'Suscripción'
                      : item.kind === 'cuota'
                        ? 'Cuota'
                        : 'Fijo'}
                    {item.paidThisMonth ? ' · Cubierto' : ' · Pendiente'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-sm font-extrabold text-[#302435] tabular-nums">
                  {formatMoney(item.amount, currency, hideBalances)}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteCommitment(item.id)}
                  aria-label={`Quitar ${item.title}`}
                  className="p-1.5 text-[#9B88AE] hover:text-[#B84A6A]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Important Dates */}
      <div className="monei-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#8A62BE]" />
            <h2 className="font-display text-[15px] font-bold text-[#302435]">
              Fechas importantes · {importantDates.length}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddDate((p) => !p)}
            className="text-[13px] font-bold text-[#C2769B] py-1"
          >
            {showAddDate ? 'Cerrar' : '+ Fecha'}
          </button>
        </div>

        {showAddDate && (
          <form
            onSubmit={handleCreateDate}
            className="p-3.5 rounded-2xl bg-[#FAF6FD] border border-[#E5D6F2] space-y-2.5"
          >
            <input
              type="text"
              required
              placeholder="Recordatorio"
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={dDate}
                onChange={(e) => setDDate(e.target.value)}
                className="px-2.5 py-2.5 text-[13px] rounded-xl border border-[#EEE2F0] bg-white"
              />
              <input
                type="text"
                placeholder="Nota breve"
                value={dNote}
                onChange={(e) => setDNote(e.target.value)}
                className="px-2.5 py-2.5 text-sm rounded-xl border border-[#EEE2F0] bg-white"
              />
            </div>
            <button type="submit" className="monei-btn-primary w-full min-h-[44px] py-2.5 text-sm">
              Guardar recordatorio
            </button>
          </form>
        )}

        <ul className="divide-y divide-[#F2EAF3]">
          {importantDates.map((d) => (
            <li
              key={d.id}
              className="py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#302435] truncate">
                  {d.title}
                </p>
                <p className="text-xs text-[#7A6783] truncate">
                  {formatShortDate(d.date)}
                  {d.note ? ` · ${d.note}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteImportantDate(d.id)}
                aria-label={`Eliminar ${d.title}`}
                className="p-1.5 text-[#9B88AE] hover:text-[#B84A6A] shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
