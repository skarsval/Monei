import React, { useState } from 'react';
import {
  Check,
  Flower2,
  Frame,
  Lamp,
  Lock,
  LogOut,
  Palette,
  RotateCcw,
  Settings,
  Sofa,
  Sparkles,
  Square,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  CasitaDecoration,
  CurrencyCode,
  LearnedRule,
  MoneiAppearance,
} from '../types/monei';
import { GoogleSignInButton } from './GoogleSignInButton';

interface CasitaViewProps {
  starsBalance: number;
  decorations: CasitaDecoration[];
  appearance: MoneiAppearance;
  currency: CurrencyCode;
  gmailConnected: boolean;
  gmailEmail: string | null;
  isConnectingGmail: boolean;
  learnedRules: LearnedRule[];
  onUnlockDecoration: (id: string) => void;
  onTogglePlaceDecoration: (id: string) => void;
  onChangeAppearance: (app: MoneiAppearance) => void;
  onChangeCurrency: (curr: CurrencyCode) => void;
  onConnectGmail: () => void;
  onDisconnectGmail: () => void;
  onRemoveLearnedRule: (id: string) => void;
  onResetAllData: () => void;
}

function DecoIcon({ category }: { category: CasitaDecoration['category'] }) {
  switch (category) {
    case 'Plantas y flores':
      return <Flower2 className="w-4 h-4 text-[#6B9F63]" />;
    case 'Lámparas':
      return <Lamp className="w-4 h-4 text-[#D99B26]" />;
    case 'Alfombras':
      return <Square className="w-4 h-4 text-[#A982D4]" />;
    case 'Cuadros':
      return <Frame className="w-4 h-4 text-[#E58CAD]" />;
    case 'Cojines':
    case 'Sofás y muebles':
      return <Sofa className="w-4 h-4 text-[#8A62BE]" />;
    default:
      return <Sparkles className="w-4 h-4 text-[#C2769B]" />;
  }
}

export const CasitaView: React.FC<CasitaViewProps> = ({
  starsBalance,
  decorations,
  appearance,
  currency,
  gmailConnected,
  gmailEmail,
  isConnectingGmail,
  learnedRules,
  onUnlockDecoration,
  onTogglePlaceDecoration,
  onChangeAppearance,
  onChangeCurrency,
  onConnectGmail,
  onDisconnectGmail,
  onRemoveLearnedRule,
  onResetAllData,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const unlockedCount = decorations.filter((d) => d.unlocked).length;

  return (
    <div className="space-y-3.5">
      {/* Casita Summary Card */}
      <div className="monei-card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sofa className="w-4 h-4 text-[#8A62BE]" />
            <h2 className="font-display text-[15px] font-bold text-[#302435]">
              Decoración · {unlockedCount}/{decorations.length}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[13px] font-extrabold text-[#6A4A12] tabular-nums">
            <Star className="w-4 h-4 text-[#D99B26] fill-[#F5C55B]" />
            {starsBalance} estrellitas
          </span>
        </div>

        <p className="text-[13px] text-[#7A6783] leading-relaxed">
          Desbloqueas objetos cuidando tus metas o revisando tus recibos.{' '}
          <strong className="text-[#5C4476]">
            Nunca pierdes tus decoraciones, aunque pauses un mes.
          </strong>
        </p>
      </div>

      {/* 2-Column House Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {decorations.map((item) => {
          const canAfford = starsBalance >= item.costStars;
          return (
            <div
              key={item.id}
              className="rounded-[18px] bg-white/85 border border-white p-3.5 shadow-[0_6px_16px_rgba(105,72,119,0.07)] flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-[#F7E7F5] flex items-center justify-center shrink-0">
                    <DecoIcon category={item.category} />
                  </div>
                  <span className="text-[11.5px] font-semibold text-[#7A6783] truncate">
                    {item.category}
                  </span>
                </div>
                <p className="text-[13.5px] font-bold text-[#302435] leading-snug">
                  {item.name}
                </p>
                <p className="text-xs text-[#7A6783] mt-1 leading-snug">
                  {item.description}
                </p>
              </div>

              {item.unlocked ? (
                <button
                  type="button"
                  onClick={() => onTogglePlaceDecoration(item.id)}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 ${
                    item.placed
                      ? 'bg-[#EFE1F8] text-[#6B4887]'
                      : 'bg-[#F8F3FB] text-[#7A6783]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{item.placed ? 'En su sala' : 'Colocar'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onUnlockDecoration(item.id)}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 ${
                    canAfford
                      ? 'monei-btn-primary'
                      : 'bg-[#F2E9F7] text-[#7A6783] cursor-not-allowed'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {canAfford
                      ? `Abrir (${item.costStars} ★)`
                      : `${item.costStars} ★`}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Accessories and Personalization */}
      <div className="monei-card space-y-2.5">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#8A62BE]" />
          <h3 className="font-display text-[15px] font-bold text-[#302435]">
            Accesorios y estilo de Monei
          </h3>
        </div>

        <div className="space-y-2">
          {(
            [
              ['clasica', 'Clásica perlada', 'Bowl rosa con flor de cerezo y noodles lavanda'],
              ['monito', 'Moñito rosa', 'Lazo dulce de cerámica pastel'],
              ['audifonos', 'Audífonos pastel', 'Para acompañarte con calma al revisar cuentas'],
              ['boina', 'Boina lavanda', 'Toque coqueto para días de metas y jardín'],
              ['lentes', 'Lentes redondos', 'Estilo estudio para organizar tu presupuesto'],
            ] as Array<[MoneiAppearance, string, string]>
          ).map(([key, title, desc]) => {
            const isSelected =
              appearance === key ||
              (key === 'lentes' && appearance === 'estudio') ||
              (key === 'boina' && appearance === 'jardin');
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeAppearance(key)}
                className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                  isSelected
                    ? 'bg-[#F4ECFC] border-[#BA91DC]'
                    : 'bg-[#FAF8FC] border-[#EEE2F0]'
                }`}
              >
                <p className="text-[13.5px] font-bold text-[#302435]">{title}</p>
                <p className="text-xs text-[#7A6783] mt-0.5">{desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Settings, Currency, Gmail & Learned Rules */}
      <div className="monei-card space-y-3.5">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#8A62BE]" />
          <h3 className="font-display text-[15px] font-bold text-[#302435]">
            Ajustes de cuenta y moneda
          </h3>
        </div>

        <div>
          <label
            htmlFor="currency-select"
            className="block text-xs font-bold text-[#7A6783] mb-1.5"
          >
            Moneda principal
          </label>
          <select
            id="currency-select"
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="w-full px-3 py-2.5 text-sm rounded-[13px] border border-[#EEE2F0] bg-white"
          >
            <option value="PEN">Soles peruanos (S/ PEN)</option>
            <option value="USD">Dólares ($ USD)</option>
            <option value="MXN">Pesos mexicanos ($ MXN)</option>
            <option value="EUR">Euros (€ EUR)</option>
          </select>
        </div>

        <div className="pt-2.5 border-t border-[#F2EAF3] space-y-2">
          <p className="text-xs font-bold text-[#7A6783]">
            Conexión con Gmail
          </p>
          {gmailConnected ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-[#302435] truncate">
                {gmailEmail || 'Cuenta conectada'}
              </span>
              <button
                type="button"
                onClick={onDisconnectGmail}
                className="px-3 py-2 rounded-xl bg-white border border-[#E1D0EE] text-xs font-bold text-[#7A3B53] inline-flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desconectar</span>
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              onClick={onConnectGmail}
              disabled={isConnectingGmail}
              label={isConnectingGmail ? 'Conectando...' : 'Conectar Gmail'}
              className="w-full"
            />
          )}
        </div>

        {learnedRules.length > 0 && (
          <div className="pt-2.5 border-t border-[#F2EAF3] space-y-2">
            <p className="text-xs font-bold text-[#7A6783]">
              Reglas aprendidas · {learnedRules.length}
            </p>
            <ul className="space-y-1.5">
              {learnedRules.map((rule) => (
                <li
                  key={rule.id}
                  className="text-xs text-[#4D3B63] flex items-center justify-between gap-2 bg-[#FAF6FD] px-3 py-2 rounded-xl"
                >
                  <span className="truncate">
                    <strong>{rule.merchantPattern}</strong> →{' '}
                    {rule.preferredKind === 'transferencia_propia'
                      ? 'Transferencia propia'
                      : rule.preferredCategory}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveLearnedRule(rule.id)}
                    aria-label={`Olvidar regla ${rule.merchantPattern}`}
                    className="text-[#9B88AE] hover:text-[#B84A6A] p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="pt-2.5 border-t border-[#F2EAF3]">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs font-bold text-[#7A6783] hover:text-[#B84A6A] inline-flex items-center gap-1.5 py-1"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restablecer mis datos locales</span>
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-[#7A3B53]">
                ¿Reiniciar metas, gastos y ahorros guardados en este dispositivo?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#C94A6A] text-white text-xs font-bold"
                >
                  Sí, restablecer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#F4ECF9] text-[#4D3B63] text-xs font-bold"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
