import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Heart,
  LogOut,
  MapPin,
  ShieldAlert,
  ShoppingCart,
  Store as StoreIcon,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCatalog } from '../hooks/useCatalog';
import { compareShoppingCart } from '../utils/comparison';
import { formatARS, formatRelativeDate } from '../utils/formatters';
import { getReputationTier } from '../utils/reputation';
import { authLoginSchema, authRegisterSchema } from '../utils/validation';
import { Button, Card } from '../components/ui/Primitives';

export function ProfilePage() {
  const {
    user,
    loading,
    isDemoAuth,
    signIn,
    signUp,
    sendPasswordReset,
    signOut,
    updateProfile,
    enterDemoSession,
  } = useAuth();
  const { showToast } = useToast();
  const {
    products,
    stores,
    prices,
    shoppingLists,
    favoriteProductIds,
    favoriteStoreIds,
  } = useCatalog();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [location, setLocation] = useState('CABA, Argentina');
  const [submitting, setSubmitting] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');

  const activeList = shoppingLists[0];
  const estimatedSavings = useMemo(() => {
    if (!activeList) return 0;
    const res = compareShoppingCart(activeList.items, products, stores, prices, 0.5);
    return res.potentialSavingsVsWorstSingle;
  }, [activeList, products, stores, prices]);

  const userContributions = useMemo(
    () =>
      user
        ? prices.filter((p) => p.user_id === user.id || (isDemoAuth && p.source === 'community'))
        : [],
    [prices, user, isDemoAuth]
  );

  const favoriteProducts = useMemo(
    () => products.filter((p) => favoriteProductIds.includes(p.id)),
    [products, favoriteProductIds]
  );

  const favoriteStores = useMemo(
    () => stores.filter((s) => favoriteStoreIds.includes(s.id)),
    [stores, favoriteStoreIds]
  );

  if (loading) {
    return <div className="h-48 rounded-2xl bg-white border border-[#E5EBE7] animate-pulse" />;
  }

  if (!user) {
    const handleAuthSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      try {
        if (authMode === 'login') {
          const parsed = authLoginSchema.safeParse({ email, password });
          if (!parsed.success) {
            showToast(parsed.error.issues[0]?.message ?? 'Datos inválidos', 'error');
            return;
          }
          await signIn(parsed.data.email, parsed.data.password);
          showToast('¡Bienvenido/a a PRECIO JUSTO!', 'success');
        } else if (authMode === 'register') {
          const parsed = authRegisterSchema.safeParse({
            email,
            password,
            full_name: fullName,
            location,
          });
          if (!parsed.success) {
            showToast(parsed.error.issues[0]?.message ?? 'Datos inválidos', 'error');
            return;
          }
          const res = await signUp(parsed.data);
          if (res.needsEmailConfirmation) {
            showToast(
              '¡Cuenta creada! Revisá tu correo para confirmar tu cuenta antes de iniciar sesión.',
              'info'
            );
            setAuthMode('login');
          } else {
            showToast('¡Cuenta creada e iniciada correctamente!', 'success');
          }
        } else {
          await sendPasswordReset(email);
          showToast('Te enviamos un correo para recuperar tu contraseña', 'success');
          setAuthMode('login');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error de autenticación', 'error');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="max-w-md mx-auto space-y-4">
        <Card className="p-6 space-y-4">
          <div className="text-center space-y-1">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center mx-auto">
              <UserIcon className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#202824]">
              {authMode === 'login'
                ? 'Iniciar sesión'
                : authMode === 'register'
                  ? 'Crear cuenta'
                  : 'Recuperar contraseña'}
            </h1>
            <p className="text-xs text-[#748078]">
              Guardá tus listas, favoritos y sumá reputación publicando precios reales.
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej: Camila López"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">
                    Localidad
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ej: CABA, Argentina"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#202824] mb-1">Correo</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-[#202824] mb-1">Contraseña</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting
                ? 'Procesando...'
                : authMode === 'login'
                  ? 'Ingresar'
                  : authMode === 'register'
                    ? 'Registrarme'
                    : 'Enviar enlace'}
            </Button>
          </form>

          <div className="flex flex-wrap justify-between gap-2 text-xs pt-2 border-t border-[#F0F4F1]">
            {authMode !== 'register' ? (
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className="text-[#117A50] font-semibold cursor-pointer"
              >
                Crear cuenta nueva
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className="text-[#117A50] font-semibold cursor-pointer"
              >
                Ya tengo cuenta
              </button>
            )}
            {authMode === 'login' && (
              <button
                type="button"
                onClick={() => setAuthMode('reset')}
                className="text-[#748078] hover:text-[#202824] cursor-pointer"
              >
                Olvidé mi contraseña
              </button>
            )}
          </div>
        </Card>

        {isDemoAuth && (
          <Card className="p-4 bg-amber-50/70 border-amber-200 space-y-2">
            <p className="text-xs text-amber-900 font-medium">
              Modo demostración sin Supabase conectado: podés probar al instante con un usuario
              demo.
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                className="flex-1"
                onClick={() => enterDemoSession(false)}
              >
                Entrar como Usuario Demo
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => enterDemoSession(true)}
              >
                Entrar como Admin Demo
              </Button>
            </div>
          </Card>
        )}
      </div>
    );
  }

  const rep = getReputationTier(user.reputation);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile({ full_name: editName, location: editLocation });
      setEditing(false);
      showToast('Perfil actualizado', 'success');
    } catch {
      showToast('No se pudo actualizar el perfil', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Tarjeta principal de perfil */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#16A36A] text-white flex items-center justify-center text-xl font-bold shrink-0">
              {user.full_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#202824]">{user.full_name}</h1>
              <p className="text-xs text-[#748078]">{user.email}</p>
              <p className="text-xs text-[#748078] inline-flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#16A36A]" />
                {user.location}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditName(user.full_name);
                setEditLocation(user.location);
                setEditing((v) => !v);
              }}
            >
              Editar
            </Button>
            <Button size="sm" variant="ghost" onClick={signOut}>
              <LogOut className="w-4 h-4" />
              Salir
            </Button>
          </div>
        </div>

        {editing && (
          <form onSubmit={handleSaveProfile} className="pt-3 border-t border-[#E5EBE7] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Localidad</label>
                <input
                  type="text"
                  required
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm">
                Guardar cambios
              </Button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="bg-[#F7F9F8] rounded-xl p-3">
            <span className="text-[11px] text-[#748078] flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[#16A36A]" />
              Reputación ({user.reputation} pts)
            </span>
            <span
              className={`mt-1 inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${rep.colorClass}`}
            >
              {rep.tier}
            </span>
          </div>

          <div className="bg-[#F7F9F8] rounded-xl p-3">
            <span className="text-[11px] text-[#748078] flex items-center gap-1">
              <ShoppingCart className="w-3.5 h-3.5 text-[#16A36A]" />
              Ahorro estimado
            </span>
            <p className="text-base font-bold text-[#117A50] mt-0.5">
              {formatARS(estimatedSavings)}
            </p>
          </div>

          <div className="bg-[#F7F9F8] rounded-xl p-3">
            <span className="text-[11px] text-[#748078]">Aportes realizados</span>
            <p className="text-base font-bold text-[#202824] mt-0.5">
              {userContributions.length} precios
            </p>
          </div>
        </div>

        {(user.role === 'admin' || user.role === 'moderator') && (
          <Link
            to="/admin"
            className="flex items-center justify-between p-3 rounded-xl bg-[#E8F5EE] text-[#117A50] text-sm font-semibold hover:bg-[#D5EDE0]"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              Abrir panel de administración
            </span>
            <span>→</span>
          </Link>
        )}
      </Card>

      {/* Productos y comercios favoritos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-[#202824] flex items-center gap-2">
            <Heart className="w-4 h-4 text-rose-500" />
            Productos favoritos ({favoriteProducts.length})
          </h2>
          {favoriteProducts.length === 0 ? (
            <p className="text-xs text-[#748078]">Todavía no guardaste productos favoritos.</p>
          ) : (
            <ul className="space-y-1.5">
              {favoriteProducts.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/producto/${p.id}`}
                    className="block text-xs font-medium text-[#202824] hover:text-[#117A50] py-1"
                  >
                    {p.brand} — {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-[#202824] flex items-center gap-2">
            <StoreIcon className="w-4 h-4 text-[#16A36A]" />
            Comercios favoritos ({favoriteStores.length})
          </h2>
          {favoriteStores.length === 0 ? (
            <p className="text-xs text-[#748078]">Todavía no guardaste comercios favoritos.</p>
          ) : (
            <ul className="space-y-1.5">
              {favoriteStores.map((s) => (
                <li key={s.id} className="text-xs text-[#202824] py-1">
                  <strong>{s.name}</strong> · {s.city}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Listas guardadas */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#202824] flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#16A36A]" />
            Listas guardadas ({shoppingLists.length})
          </h2>
          <Link to="/mi-lista" className="text-xs font-semibold text-[#117A50]">
            Administrar
          </Link>
        </div>
        {shoppingLists.length === 0 ? (
          <p className="text-xs text-[#748078]">
            Todavía no creaste listas de compras. Podés armar una en Mi lista.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {shoppingLists.map((list) => (
              <Link
                key={list.id}
                to="/mi-lista"
                className="text-xs font-medium px-3 py-1.5 rounded-xl bg-[#F7F9F8] border border-[#E5EBE7] hover:border-[#16A36A] text-[#202824]"
              >
                {list.name} ({list.items.length})
              </Link>
            ))}
          </div>
        )}
      </Card>

      {/* Historial de aportes */}
      <Card className="p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-[#202824]">Tus últimos aportes</h2>
        {userContributions.length === 0 ? (
          <p className="text-xs text-[#748078]">
            Todavía no publicaste precios. Podés hacerlo desde la sección Comunidad.
          </p>
        ) : (
          <div className="divide-y divide-[#F0F4F1]">
            {userContributions.slice(0, 8).map((c) => {
              const p = products.find((x) => x.id === c.product_id);
              return (
                <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                  <span>
                    {p ? `${p.brand} ${p.name}` : 'Producto'} · {formatRelativeDate(c.reported_at)}
                  </span>
                  <span className="font-bold text-[#202824]">{formatARS(c.price)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
