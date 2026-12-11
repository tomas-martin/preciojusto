-- ============================================================================
-- PRECIO JUSTO - Catálogo inicial real de Argentina (sin precios ficticios)
-- Ejecutar en Supabase SQL Editor para disponer de categorías y productos reales
-- listos para que los usuarios publiquen precios reales.
-- ============================================================================

INSERT INTO public.categories (name, slug, icon) VALUES
  ('Almacén', 'almacen', 'Package'),
  ('Bebidas', 'bebidas', 'CupSoda'),
  ('Lácteos', 'lacteos', 'Milk'),
  ('Limpieza', 'limpieza', 'Sparkles'),
  ('Higiene personal', 'higiene-personal', 'HeartHandshake'),
  ('Frutas y verduras', 'frutas-y-verduras', 'Apple'),
  ('Carnes', 'carnes', 'Beef'),
  ('Congelados', 'congelados', 'Snowflake')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.products (name, brand, description, barcode, category_id, unit_type, quantity, normalized_unit, is_demo)
SELECT v.name, v.brand, v.description, v.barcode, c.id, v.unit_type, v.quantity, v.normalized_unit, FALSE
FROM (VALUES
  ('Leche Entera UAT Clásica', 'La Serenísima', 'Leche entera larga vida fortificada con vitaminas A y D.', '7790742123401', 'lacteos', 'l', 1.0, 'l'),
  ('Yerba Mate Suave', 'Playadito', 'Yerba mate elaborada con palo, paquete de 1 kg.', '7793704000105', 'almacen', 'kg', 1.0, 'kg'),
  ('Yerba Mate Tradicional', 'Taragüi', 'Yerba mate con palo, paquete de 500 g.', '7790387011203', 'almacen', 'g', 500.0, 'kg'),
  ('Aceite de Girasol Puro', 'Cocinero', 'Aceite de girasol 100% puro, botella de 1,5 litros.', '7790060023104', 'almacen', 'l', 1.5, 'l'),
  ('Fideos Tallarines al Huevo', 'Matarazzo', 'Pastas secas tallarines al huevo.', '7790070412308', 'almacen', 'g', 500.0, 'kg'),
  ('Gaseosa Cola Original', 'Coca-Cola', 'Bebida sin alcohol gasificada sabor cola.', '7790895000997', 'bebidas', 'l', 2.25, 'l'),
  ('Detergente Líquido Concentrado', 'Magistral', 'Detergente lavavajillas limón.', '7790011500201', 'limpieza', 'ml', 500.0, 'l'),
  ('Papel Higiénico Doble Hoja x4', 'Higienol', 'Pack de 4 rollos doble hoja.', '7790250003109', 'higiene-personal', 'pack', 4.0, 'unidad'),
  ('Papas Bastón Prefritas', 'McCain', 'Papas congeladas listas para horno o freidora.', '7798038900110', 'congelados', 'g', 700.0, 'kg')
) AS v(name, brand, description, barcode, cat_slug, unit_type, quantity, normalized_unit)
JOIN public.categories c ON c.slug = v.cat_slug
ON CONFLICT DO NOTHING;
