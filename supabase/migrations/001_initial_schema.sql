-- ============================================================================
-- PRECIO JUSTO - Esquema inicial PostgreSQL / Supabase
-- Incluye tablas relacionales, índices, restricciones, triggers anti-duplicados
-- y políticas de seguridad Row Level Security (RLS).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Usuario',
  email TEXT NOT NULL,
  avatar_url TEXT,
  location TEXT DEFAULT 'CABA, Argentina',
  reputation INTEGER NOT NULL DEFAULT 0 CHECK (reputation >= 0),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT 'package',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PRODUCTS
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  description TEXT,
  barcode TEXT UNIQUE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  image_url TEXT,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('kg', 'g', 'l', 'ml', 'unidad', 'pack')),
  quantity NUMERIC(10, 3) NOT NULL CHECK (quantity > 0),
  normalized_unit TEXT NOT NULL CHECK (normalized_unit IN ('kg', 'l', 'unidad')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Evitar duplicados por nombre + marca + cantidad + unidad
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_unique_identity
  ON public.products (LOWER(name), LOWER(brand), quantity, unit_type);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_search ON public.products USING gin (to_tsvector('spanish', name || ' ' || brand));

-- 4. STORES
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Supermercado',
  hours TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  phone TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stores_city ON public.stores(LOWER(city));

-- 5. PRICES
CREATE TABLE IF NOT EXISTS public.prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price > 0 AND price < 100000000),
  image_url TEXT,
  notes TEXT,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'community_confirmed', 'verified', 'flagged', 'rejected')),
  source TEXT NOT NULL DEFAULT 'community'
    CHECK (source IN ('community', 'official', 'demo')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prices_product_store_date
  ON public.prices(product_id, store_id, reported_at DESC);
CREATE INDEX IF NOT EXISTS idx_prices_reported_at ON public.prices(reported_at DESC);
CREATE INDEX IF NOT EXISTS idx_prices_status ON public.prices(verification_status);

-- 6. SHOPPING LISTS
CREATE TABLE IF NOT EXISTS public.shopping_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shopping_lists_user ON public.shopping_lists(user_id);

-- 7. SHOPPING LIST ITEMS
CREATE TABLE IF NOT EXISTS public.shopping_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_list_id UUID NOT NULL REFERENCES public.shopping_lists(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 999),
  notes TEXT,
  purchased BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (shopping_list_id, product_id)
);

-- 8. FAVORITES (Productos favoritos)
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

-- 8b. FAVORITE STORES (Comercios favoritos)
CREATE TABLE IF NOT EXISTS public.favorite_stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, store_id)
);

-- 9. OFFERS
CREATE TABLE IF NOT EXISTS public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  previous_price NUMERIC(12, 2) CHECK (previous_price IS NULL OR previous_price > 0),
  current_price NUMERIC(12, 2) NOT NULL CHECK (current_price > 0),
  discount_percentage NUMERIC(5, 2) CHECK (discount_percentage IS NULL OR (discount_percentage >= 0 AND discount_percentage <= 100)),
  valid_until TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'community' CHECK (source IN ('community', 'verified', 'demo')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offers_valid_until ON public.offers(valid_until);

-- 10. PRICE CONFIRMATIONS
CREATE TABLE IF NOT EXISTS public.price_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_id UUID NOT NULL REFERENCES public.prices(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_valid BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (price_id, user_id)
);

-- 11. REPORTS
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_id UUID NOT NULL REFERENCES public.prices(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 5),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (price_id, user_id)
);

-- 12. ADMIN AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- FUNCIONES Y TRIGGERS DE VALIDACIÓN BACKEND
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'moderator')
  );
$$;

-- Crear perfil automáticamente al registrarse un usuario en auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevenir duplicados recientes y marcar reportes sospechosos en backend
CREATE OR REPLACE FUNCTION public.validate_price_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_duplicate_count INTEGER;
  median_price NUMERIC;
BEGIN
  -- Evitar que el usuario publique exactamente el mismo precio en el mismo comercio dentro de las últimas 12 horas
  IF NEW.user_id IS NOT NULL AND NEW.source = 'community' THEN
    SELECT COUNT(*) INTO recent_duplicate_count
    FROM public.prices
    WHERE product_id = NEW.product_id
      AND store_id = NEW.store_id
      AND user_id = NEW.user_id
      AND ABS(price - NEW.price) < 0.01
      AND reported_at > NOW() - INTERVAL '12 hours';

    IF recent_duplicate_count > 0 THEN
      RAISE EXCEPTION 'Ya reportaste este mismo precio en este comercio recientemente.';
    END IF;
  END IF;

  -- Nunca permitir que un usuario común publique directamente como 'verified'
  IF NEW.source = 'community' AND NEW.verification_status = 'verified' AND NOT public.is_admin() THEN
    NEW.verification_status := 'pending';
  END IF;

  -- Detección básica de valores atípicos (>250% o <30% de la mediana histórica reciente)
  SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY price) INTO median_price
  FROM public.prices
  WHERE product_id = NEW.product_id
    AND verification_status IN ('verified', 'community_confirmed', 'pending')
    AND reported_at > NOW() - INTERVAL '60 days';

  IF median_price IS NOT NULL AND median_price > 0 THEN
    IF NEW.price > median_price * 2.5 OR NEW.price < median_price * 0.3 THEN
      NEW.verification_status := 'flagged';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_price_submission ON public.prices;
CREATE TRIGGER trg_validate_price_submission
  BEFORE INSERT ON public.prices
  FOR EACH ROW EXECUTE FUNCTION public.validate_price_submission();

-- Actualizar estado de verificación y reputación tras confirmaciones
CREATE OR REPLACE FUNCTION public.handle_price_confirmation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  valid_votes INTEGER;
  invalid_votes INTEGER;
  author_id UUID;
BEGIN
  SELECT user_id INTO author_id FROM public.prices WHERE id = NEW.price_id;

  SELECT
    COUNT(*) FILTER (WHERE is_valid = TRUE),
    COUNT(*) FILTER (WHERE is_valid = FALSE)
  INTO valid_votes, invalid_votes
  FROM public.price_confirmations
  WHERE price_id = NEW.price_id;

  IF valid_votes >= 2 AND invalid_votes = 0 THEN
    UPDATE public.prices
    SET verification_status = 'community_confirmed'
    WHERE id = NEW.price_id AND verification_status = 'pending';

    IF author_id IS NOT NULL THEN
      UPDATE public.profiles SET reputation = reputation + 5 WHERE id = author_id;
    END IF;
  ELSIF invalid_votes >= 2 THEN
    UPDATE public.prices
    SET verification_status = 'flagged'
    WHERE id = NEW.price_id AND verification_status IN ('pending', 'community_confirmed');
  END IF;

  -- Sumar 1 punto al confirmador por participar
  UPDATE public.profiles SET reputation = reputation + 1 WHERE id = NEW.user_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_price_confirmation ON public.price_confirmations;
CREATE TRIGGER trg_price_confirmation
  AFTER INSERT ON public.price_confirmations
  FOR EACH ROW EXECUTE FUNCTION public.handle_price_confirmation();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorite_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Perfiles visibles públicamente" ON public.profiles FOR SELECT USING (TRUE);
CREATE POLICY "Usuario crea su propio perfil" ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);
CREATE POLICY "Usuario edita su propio perfil" ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));
CREATE POLICY "Admin gestiona perfiles" ON public.profiles FOR ALL USING (public.is_admin());

-- CATEGORIES, PRODUCTS, STORES, OFFERS (lectura pública, escritura autenticada/admin)
CREATE POLICY "Lectura pública categorías" ON public.categories FOR SELECT USING (TRUE);
CREATE POLICY "Admin gestiona categorías" ON public.categories FOR ALL USING (public.is_admin());

CREATE POLICY "Lectura pública productos" ON public.products FOR SELECT USING (TRUE);
CREATE POLICY "Usuarios autenticados crean productos" ON public.products FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND is_demo = FALSE);
CREATE POLICY "Admin gestiona productos" ON public.products FOR ALL USING (public.is_admin());

CREATE POLICY "Lectura pública comercios" ON public.stores FOR SELECT USING (TRUE);
CREATE POLICY "Usuarios autenticados crean comercios" ON public.stores FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND is_demo = FALSE);
CREATE POLICY "Admin gestiona comercios" ON public.stores FOR ALL USING (public.is_admin());

CREATE POLICY "Lectura pública ofertas" ON public.offers FOR SELECT USING (TRUE);
CREATE POLICY "Admin gestiona ofertas" ON public.offers FOR ALL USING (public.is_admin());

-- PRICES
CREATE POLICY "Lectura pública precios no rechazados" ON public.prices FOR SELECT
  USING (verification_status <> 'rejected' OR public.is_admin() OR auth.uid() = user_id);
CREATE POLICY "Usuarios autenticados publican precios" ON public.prices FOR INSERT
  WITH CHECK (auth.uid() = user_id AND source = 'community');
CREATE POLICY "Admin gestiona precios" ON public.prices FOR ALL USING (public.is_admin());

-- SHOPPING LISTS & ITEMS
CREATE POLICY "Usuario ve sus listas" ON public.shopping_lists FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Usuario crea sus listas" ON public.shopping_lists FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuario actualiza sus listas" ON public.shopping_lists FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Usuario elimina sus listas" ON public.shopping_lists FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Usuario gestiona ítems de sus listas" ON public.shopping_list_items FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.shopping_lists sl
      WHERE sl.id = shopping_list_id AND sl.user_id = auth.uid()
    )
  );

-- FAVORITES
CREATE POLICY "Usuario gestiona sus favoritos" ON public.favorites FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Usuario gestiona sus comercios favoritos" ON public.favorite_stores FOR ALL USING (auth.uid() = user_id);

-- CONFIRMATIONS & REPORTS
CREATE POLICY "Lectura pública confirmaciones" ON public.price_confirmations FOR SELECT USING (TRUE);
CREATE POLICY "Usuario confirma precios" ON public.price_confirmations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuario crea reportes" ON public.reports FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Usuario ve sus reportes o admin ve todos" ON public.reports FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Admin gestiona reportes" ON public.reports FOR UPDATE USING (public.is_admin());

-- AUDIT LOGS
CREATE POLICY "Solo admin ve logs de auditoría" ON public.admin_audit_logs FOR SELECT USING (public.is_admin());
CREATE POLICY "Solo admin inserta logs de auditoría" ON public.admin_audit_logs FOR INSERT WITH CHECK (public.is_admin());

-- ============================================================================
-- STORAGE BUCKET PARA FOTOGRAFÍAS DE PRECIOS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('price-evidence', 'price-evidence', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Imágenes de precios públicas" ON storage.objects FOR SELECT
  USING (bucket_id = 'price-evidence');

CREATE POLICY "Usuarios autenticados suben fotos de precios" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'price-evidence' AND auth.uid() IS NOT NULL);
