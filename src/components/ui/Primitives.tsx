import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Database, WifiOff } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';

export function Card({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border border-[#E5EBE7] shadow-[0_2px_10px_rgba(32,40,36,0.04)] ${
        onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A36A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants = {
    primary: 'bg-[#16A36A] text-white hover:bg-[#117A50] active:bg-[#0E6441]',
    secondary: 'bg-[#E8F5EE] text-[#117A50] hover:bg-[#D5EDE0]',
    outline: 'bg-white border border-[#D4DDD8] text-[#202824] hover:bg-[#F7F9F8]',
    ghost: 'bg-transparent text-[#748078] hover:bg-[#EDF2EF] hover:text-[#202824]',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };

  const sizes = {
    sm: 'text-xs px-3 py-2 min-h-[36px]',
    md: 'text-sm px-4 py-2.5 min-h-[44px]',
    lg: 'text-base px-5 py-3 min-h-[48px]',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function DemoBanner() {
  if (isSupabaseConfigured) return null;
  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-center gap-2">
      <Database className="w-3.5 h-3.5 shrink-0 text-amber-700" />
      <span>
        <strong>Datos de demostración:</strong> estás viendo precios ficticios de prueba. Conectá
        Supabase en <code className="bg-amber-100 px-1 rounded">.env</code> para datos reales.
      </span>
    </div>
  );
}

export function OfflineBanner({ isOnline }: { isOnline: boolean }) {
  if (isOnline) return null;
  return (
    <div className="bg-[#202824] text-white px-4 py-2 text-xs flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Sin conexión — Mostrando datos guardados en caché. Se actualizará al reconectar.</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="p-8 text-center flex flex-col items-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#202824]">{title}</h3>
      <p className="text-sm text-[#748078] max-w-sm">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}
