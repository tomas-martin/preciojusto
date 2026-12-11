import type { ReputationTier } from '../types/domain';

export function getReputationTier(points: number): {
  tier: ReputationTier;
  colorClass: string;
  nextTierPoints: number | null;
} {
  if (points >= 150) {
    return {
      tier: 'Verificador comunitario',
      colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      nextTierPoints: null,
    };
  }
  if (points >= 50) {
    return {
      tier: 'Colaborador confiable',
      colorClass: 'bg-teal-100 text-teal-800 border-teal-200',
      nextTierPoints: 150,
    };
  }
  if (points >= 15) {
    return {
      tier: 'Colaborador',
      colorClass: 'bg-sky-100 text-sky-800 border-sky-200',
      nextTierPoints: 50,
    };
  }
  return {
    tier: 'Usuario nuevo',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200',
    nextTierPoints: 15,
  };
}
