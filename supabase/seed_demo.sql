-- ============================================================================
-- PRECIO JUSTO - Datos iniciales de demostración (claramente marcados is_demo / source = 'demo')
-- Ejecutar luego de 001_initial_schema.sql si deseás poblar un entorno de pruebas.
-- ============================================================================

INSERT INTO public.categories (name, slug, icon) VALUES
  ('Almacén', 'almacen', 'package'),
  ('Bebidas', 'bebidas', 'cup-soda'),
  ('Lácteos', 'lacteos', 'milk'),
  ('Limpieza', 'limpieza', 'sparkles'),
  ('Higiene personal', 'higiene-personal', 'heart-handshake'),
  ('Frutas y verduras', 'frutas-y-verduras', 'apple'),
  ('Carnes', 'carnes', 'beef'),
  ('Congelados', 'congelados', 'snowflake')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.stores (id, name, address, city, category, hours, latitude, longitude, is_demo) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Supermercado Central (Demo)', 'Av. Rivadavia 4520', 'CABA', 'Hipermercado', '08:00 - 22:00', -34.618, -58.431, TRUE),
  ('11111111-1111-4111-8111-111111111102', 'Mercado del Barrio (Demo)', 'Av. Santa Fe 2890', 'CABA', 'Supermercado de cercanía', '08:30 - 21:30', -34.593, -58.406, TRUE),
  ('11111111-1111-4111-8111-111111111103', 'Mayorista Sur (Demo)', 'Av. Hipólito Yrigoyen 8100', 'Lomas de Zamora', 'Mayorista', '08:00 - 20:00', -34.761, -58.402, TRUE),
  ('11111111-1111-4111-8111-111111111104', 'Autoservicio Norte (Demo)', 'Bv. San Juan 540', 'Córdoba', 'Autoservicio', '09:00 - 21:00', -31.420, -64.188, TRUE)
ON CONFLICT (id) DO NOTHING;
