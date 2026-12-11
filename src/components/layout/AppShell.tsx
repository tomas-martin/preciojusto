import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Home,
  Search,
  ShoppingCart,
  Users,
  User,
  ScanBarcode,
  Store,
  Tag,
  ShieldAlert,
  Download,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useCatalog } from '../../hooks/useCatalog';
import { DemoBanner, OfflineBanner } from '../ui/Primitives';
import { BarcodeScannerModal } from '../scanner/BarcodeScannerModal';

const MOBILE_NAV = [
  { to: '/', label: 'Inicio', icon: Home },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/mi-lista', label: 'Mi lista', icon: ShoppingCart },
  { to: '/comunidad', label: 'Comunidad', icon: Users },
  { to: '/perfil', label: 'Perfil', icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const isOnline = useOnlineStatus();
  const { canInstall, promptInstall } = usePWAInstall();
  const { shoppingLists } = useCatalog();
  const [scannerOpen, setScannerOpen] = useState(false);

  const activeListItemsCount =
    shoppingLists[0]?.items.filter((i) => !i.purchased).length ?? 0;

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F9F8] text-[#202824]">
      <OfflineBanner isOnline={isOnline} />
      <DemoBanner />

      <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto">
        {/* Sidebar Desktop */}
        <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 bg-white border-r border-[#E5EBE7] p-4 sticky top-0 h-dvh">
          <Link to="/" className="flex items-center gap-2.5 px-2 py-2 mb-6">
            <div className="w-9 h-9 rounded-xl bg-[#16A36A] flex items-center justify-center text-white font-bold text-lg shadow-xs">
              PJ
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-[#202824] block leading-none">
                PRECIO JUSTO
              </span>
              <span className="text-[11px] text-[#748078]">Argentina · Comunidad</span>
            </div>
          </Link>

          <nav className="space-y-1 flex-1">
            {MOBILE_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F5EE] text-[#117A50] font-semibold'
                      : 'text-[#748078] hover:bg-[#F7F9F8] hover:text-[#202824]'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <item.icon className="w-5 h-5" />
                  {item.label}
                </span>
                {item.to === '/mi-lista' && activeListItemsCount > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#16A36A] text-white">
                    {activeListItemsCount}
                  </span>
                )}
              </NavLink>
            ))}

            <div className="pt-4 mt-4 border-t border-[#E5EBE7] space-y-1">
              <NavLink
                to="/comercios"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F5EE] text-[#117A50] font-semibold'
                      : 'text-[#748078] hover:bg-[#F7F9F8] hover:text-[#202824]'
                  }`
                }
              >
                <Store className="w-5 h-5" />
                Comercios
              </NavLink>

              <NavLink
                to="/ofertas"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F5EE] text-[#117A50] font-semibold'
                      : 'text-[#748078] hover:bg-[#F7F9F8] hover:text-[#202824]'
                  }`
                }
              >
                <Tag className="w-5 h-5" />
                Ofertas
              </NavLink>

              {(user?.role === 'admin' || user?.role === 'moderator') && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#E8F5EE] text-[#117A50] font-semibold'
                        : 'text-[#748078] hover:bg-[#F7F9F8] hover:text-[#202824]'
                    }`
                  }
                >
                  <ShieldAlert className="w-5 h-5" />
                  Administración
                </NavLink>
              )}
            </div>
          </nav>

          <div className="space-y-2 pt-4 border-t border-[#E5EBE7]">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#16A36A] text-white text-sm font-semibold hover:bg-[#117A50] transition-colors cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4" />
              Escanear producto
            </button>

            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#D4DDD8] text-xs font-semibold text-[#202824] hover:bg-[#F7F9F8] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#16A36A]" />
                Instalar app
              </button>
            )}
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Header */}
          <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E5EBE7] px-4 py-3 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#16A36A] flex items-center justify-center text-white font-bold text-sm">
                PJ
              </div>
              <span className="font-bold text-base tracking-tight text-[#202824]">
                PRECIO JUSTO
              </span>
            </Link>

            <div className="flex items-center gap-2">
              {canInstall && (
                <button
                  type="button"
                  onClick={promptInstall}
                  className="px-2.5 py-1.5 rounded-xl bg-[#E8F5EE] text-[#117A50] text-xs font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Instalar
                </button>
              )}
              <Link
                to="/ofertas"
                className="p-2 rounded-xl text-[#748078] hover:bg-[#F7F9F8]"
                aria-label="Ofertas"
              >
                <Tag className="w-5 h-5" />
              </Link>
              <Link
                to="/comercios"
                className="p-2 rounded-xl text-[#748078] hover:bg-[#F7F9F8]"
                aria-label="Comercios"
              >
                <Store className="w-5 h-5" />
              </Link>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="p-2 rounded-xl bg-[#16A36A] text-white"
                aria-label="Escanear código de barras"
              >
                <ScanBarcode className="w-5 h-5" />
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 py-4 md:px-8 md:py-6 pb-24 md:pb-8 max-w-5xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5EBE7] safe-bottom"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-[#16A36A] font-semibold' : 'text-[#748078]'
                }`
              }
            >
              <div className="relative">
                <item.icon className="w-5 h-5" />
                {item.to === '/mi-lista' && activeListItemsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#16A36A] text-white text-[10px] font-bold flex items-center justify-center">
                    {activeListItemsCount}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
