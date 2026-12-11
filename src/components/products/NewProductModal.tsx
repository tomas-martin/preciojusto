import { useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../../hooks/useCatalog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { createProduct } from '../../services/dataService';
import { newProductSchema } from '../../utils/validation';
import { Button, Card } from '../ui/Primitives';

export function NewProductModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (productId: string) => void;
}) {
  const { categories } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitType, setUnitType] = useState<'kg' | 'g' | 'l' | 'ml' | 'unidad' | 'pack'>('unidad');
  const [quantity, setQuantity] = useState('1');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const effectiveCategoryId = categoryId || categories[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Iniciá sesión para registrar un producto.', 'info');
      return;
    }

    const parsed = newProductSchema.safeParse({
      name,
      brand,
      barcode: barcode.trim() || undefined,
      category_id: effectiveCategoryId,
      unit_type: unitType,
      quantity: Number(quantity),
    });

    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Revisá los datos del producto', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await createProduct(parsed.data);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast('Producto registrado en el catálogo', 'success');
      setName('');
      setBrand('');
      setBarcode('');
      setQuantity('1');
      onCreated?.(created.id);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al registrar producto', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <Card className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E5EBE7]">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-[#16A36A]" />
            <h2 className="text-base font-bold text-[#202824]">Registrar nuevo producto</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#748078] hover:bg-[#F7F9F8]"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#202824] mb-1">Nombre *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Yerba Mate Suave"
              className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#202824] mb-1">Marca *</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ej: Playadito"
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#202824] mb-1">Categoría *</label>
              <select
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#202824] mb-1">Cantidad *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#202824] mb-1">Unidad *</label>
              <select
                value={unitType}
                onChange={(e) =>
                  setUnitType(e.target.value as 'kg' | 'g' | 'l' | 'ml' | 'unidad' | 'pack')
                }
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="unidad">Unidad</option>
                <option value="g">Gramos (g)</option>
                <option value="kg">Kilogramos (kg)</option>
                <option value="ml">Mililitros (ml)</option>
                <option value="l">Litros (l)</option>
                <option value="pack">Pack</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#202824] mb-1">
              Código de barras (opcional)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ej: 7793704000105"
              className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar producto'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
