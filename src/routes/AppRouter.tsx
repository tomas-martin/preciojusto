import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { HomePage } from '../pages/HomePage';
import { SearchPage } from '../pages/SearchPage';
import { ProductDetailPage } from '../pages/ProductDetailPage';
import { ShoppingListsPage } from '../pages/ShoppingListsPage';
import { CommunityPage } from '../pages/CommunityPage';
import { StoresPage } from '../pages/StoresPage';
import { OffersPage } from '../pages/OffersPage';
import { ProfilePage } from '../pages/ProfilePage';
import { AdminPage } from '../pages/AdminPage';

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppShell>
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
      </AppShell>
    </BrowserRouter>
  );
}
