import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';

const HomePage = lazy(() => import('../pages/HomePage').then((m) => ({ default: m.HomePage })));
const SearchPage = lazy(() =>
  import('../pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const ProductDetailPage = lazy(() =>
  import('../pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ShoppingListsPage = lazy(() =>
  import('../pages/ShoppingListsPage').then((m) => ({ default: m.ShoppingListsPage }))
);
const CommunityPage = lazy(() =>
  import('../pages/CommunityPage').then((m) => ({ default: m.CommunityPage }))
);
const StoresPage = lazy(() =>
  import('../pages/StoresPage').then((m) => ({ default: m.StoresPage }))
);
const OffersPage = lazy(() =>
  import('../pages/OffersPage').then((m) => ({ default: m.OffersPage }))
);
const ProfilePage = lazy(() =>
  import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const AdminPage = lazy(() =>
  import('../pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);

function PageLoader() {
  return (
    <div className="space-y-3">
      <div className="h-24 rounded-2xl bg-white border border-[#E5EBE7] animate-pulse" />
      <div className="h-40 rounded-2xl bg-white border border-[#E5EBE7] animate-pulse" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/buscar" element={<SearchPage />} />
            <Route path="/producto/:id" element={<ProductDetailPage />} />
            <Route path="/mi-lista" element={<ShoppingListsPage />} />
            <Route path="/comunidad" element={<CommunityPage />} />
            <Route path="/comercios" element={<StoresPage />} />
            <Route path="/ofertas" element={<OffersPage />} />
            <Route path="/perfil" element={<ProfilePage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </BrowserRouter>
  );
}
