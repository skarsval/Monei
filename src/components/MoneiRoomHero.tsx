import React, { useEffect, useMemo, useState } from 'react';
import { Heart } from 'lucide-react';
import type {
  CasitaDecoration,
  MoneiAppearance,
} from '../types/monei';
import {
  getDailyMoneiStatus,
  type MascotPose,
  type MoneiMessageContext,
} from '../lib/moneiMessages';

interface MoneiRoomHeroProps {
  messageContext: MoneiMessageContext;
  appearance: MoneiAppearance;
  placedDecorations: CasitaDecoration[];
  favoriteQuotes: string[];
  onToggleFavoriteQuote: (quote: string) => void;
}

const POSE_ASSETS: Record<
  MascotPose,
  {
    src: string;
    alt: string;
  }
> = {
  tranquila: {
    src: '/src/assets/images/monei_mascot_tranquila_1796069304596.png',
    alt: 'Monei Ramen tranquila acompañando tus finanzas',
  },
  feliz: {
    src: '/src/assets/images/monei_mascot_feliz_1796069305398.png',
    alt: 'Monei Ramen feliz sosteniendo su estrella de logro',
  },
  preocupada: {
    src: '/src/assets/images/monei_mascot_preocupada_1796069305993.png',
    alt: 'Monei Ramen atenta cuidando tus gastos con cariño',
  },
  enfocada: {
    src: '/src/assets/images/monei_mascot_enfocada_1796069306604.png',
    alt: 'Monei Ramen con lentes organizando tus cuentas en su laptop',
  },
  descanso: {
    src: '/src/assets/images/monei_mascot_descanso_1796069307530.png',
    alt: 'Monei Ramen descansando tranquila sobre su almohadita',
  },
  casita: {
    src: '/src/assets/images/monei_casita_stage_1796069309200.png',
    alt: 'Casita pastel de Monei Ramen con su sofá y lámpara',
  },
};

export const MoneiRoomHero: React.FC<MoneiRoomHeroProps> = ({
  messageContext,
  appearance: _appearance,
  placedDecorations: _placedDecorations,
  favoriteQuotes,
  onToggleFavoriteQuote,
}) => {
  const [imgError, setImgError] = useState(false);

  const { tab } = messageContext;

  const dailyStatus = useMemo(
    () => getDailyMoneiStatus(messageContext),
    [messageContext],
  );

  useEffect(() => {
    setImgError(false);
  }, [tab, dailyStatus.pose]);

  const asset = POSE_ASSETS[dailyStatus.pose];
  const isSaved = favoriteQuotes.includes(dailyStatus.message);
  const isInicio = tab === 'inicio';
  const isCasita = tab === 'casita';

  return (
    <div className="monei-stage mb-1">
      {/* Subtle 4-point ambient sparkles floating around Monei */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-7 top-20 text-white/95 text-base select-none"
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-6 top-32 text-white/85 text-sm select-none"
      >
        ✦
      </span>

      {/* Centered floating white speech bubble pointing down at Monei */}
      <div
        key={`${tab}_${dailyStatus.message}`}
        className="monei-speech-bubble flex items-center gap-2 mb-1"
        aria-live="polite"
      >
        <span className="flex-1">{dailyStatus.message}</span>
        <button
          type="button"
          onClick={() => onToggleFavoriteQuote(dailyStatus.message)}
          aria-label={
            isSaved
              ? 'Quitar mensajito de hoy de favoritos'
              : 'Guardar mensajito de hoy'
          }
          className={`shrink-0 p-1 transition-colors ${
            isSaved ? 'text-[#D85A7F]' : 'text-[#C6B3D1] hover:text-[#D85A7F]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#D85A7F]' : ''}`} />
        </button>
      </div>

      {/* Transparent borderless 3D Monei floating directly on the app's pastel gradient */}
      {!imgError ? (
        <img
          src={asset.src}
          alt={asset.alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`monei-mascot-blend block object-contain select-none ${
            isCasita
              ? 'h-[214px] w-auto max-w-[310px]'
              : isInicio
                ? 'h-[238px] w-auto max-w-[270px]'
                : 'h-[176px] w-auto max-w-[215px]'
          }`}
        />
      ) : (
        <div className="w-44 h-44 rounded-full bg-white/60 flex items-center justify-center text-center p-4 text-sm text-[#76528E] font-semibold">
          {dailyStatus.message}
        </div>
      )}
    </div>
  );
};
