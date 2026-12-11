import { z } from 'zod';

export const priceSubmissionSchema = z.object({
  product_id: z.string().min(1, 'Seleccioná un producto'),
  store_id: z.string().min(1, 'Seleccioná un comercio'),
  price: z
    .number({ error: 'Ingresá un precio válido' })
    .positive('El precio debe ser mayor a $ 0')
    .max(50000000, 'El precio ingresado supera el límite permitido'),
  reported_at: z.string().min(1, 'Indicá la fecha del reporte'),
  notes: z.string().max(240, 'Máximo 240 caracteres').optional(),
  image_url: z.string().optional(),
});

export const newProductSchema = z.object({
  name: z.string().trim().min(2, 'Ingresá el nombre del producto').max(120),
  brand: z.string().trim().min(1, 'Ingresá la marca').max(80),
  barcode: z.string().trim().max(32).optional(),
  category_id: z.string().min(1, 'Seleccioná una categoría'),
  unit_type: z.enum(['kg', 'g', 'l', 'ml', 'unidad', 'pack']),
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
});

export const reportPriceSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Contanos brevemente el motivo (mínimo 5 caracteres)')
    .max(300, 'Máximo 300 caracteres'),
});

export const authLoginSchema = z.object({
  email: z.string().trim().email('Ingresá un correo electrónico válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

export const authRegisterSchema = authLoginSchema.extend({
  full_name: z.string().trim().min(2, 'Ingresá tu nombre').max(80),
  location: z.string().trim().min(2, 'Ingresá tu localidad').max(80),
});

export const shoppingListNameSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(60, 'Máximo 60 caracteres');
