import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Camera, CameraOff, Search, X, PlusCircle } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../../hooks/useCatalog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { createProduct } from '../../services/dataService';
import { newProductSchema } from '../../utils/validation';
import { Button, Card } from '../ui/Primitives';

export function BarcodeScannerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { products, categories } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);

  // Formulario para registrar producto nuevo si no existe
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newUnitType, setNewUnitType] = useState<'kg' | 'g' | 'l' | 'ml' | 'unidad' | 'pack'>('unidad');
  const [newQty, setNewQty] = useState('1');
  const [saving, setSaving] = useState(false);

  const handleCodeDetected = (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    const found = products.find((p) => p.barcode === clean);
    if (found) {
      showToast(`Producto encontrado: ${found.name}`, 'success');
      onClose();
      navigate(`/producto/${found.id}`);
    } else {
      setNotFoundCode(clean);
      setNewCategoryId(categories[0]?.id ?? '');
    }
  };

  useEffect(() => {
    if (!open || notFoundCode) return;

    let controls: { stop: () => void } | null = null;
    let active = true;
    setCameraError(null);

    const startScanner = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Tu navegador o dispositivo no tiene acceso a cámara disponible.');
        return;
      }

      try {
        const reader = new BrowserMultiFormatReader();
        if (!videoRef.current) return;
        controls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result, _error) => {
            if (!active) return;
            if (result) {
              controls?.stop();
              handleCodeDetected(result.getText());
            }
          }
        );
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setCameraError(
            'Permiso de cámara denegado. Habilitá el acceso en tu navegador o ingresá el código manualmente.'
          );
        } else {
          setCameraError(
            'No pudimos iniciar la cámara. Podés ingresar el código de barras manualmente abajo.'
          );
        }
      }
    };

    startScanner();

    return () => {
      active = false;
      controls?.stop();
    };
  }, [open, notFoundCode]);

  if (!open) return null;

  const handleRegisterProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Iniciá sesión para registrar un producto nuevo.', 'info');
      onClose();
      navigate('/perfil');
      return;
    }

    const parsed = newProductSchema.safeParse({
      name: newName,
      brand: newBrand,
      barcode: notFoundCode ?? undefined,
      category_id: newCategoryId,
      unit_type: newUnitType,
      quantity: Number(newQty),
    });

    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Revisá los datos del producto', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await createProduct(parsed.data);
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast('Producto registrado correctamente', 'success');
      onClose();
      navigate(`/producto/${created.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al guardar producto', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <Card className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E5EBE7]">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#16A36A]" />
            <h2 className="text-base font-bold text-[#202824]">Escanear código de barras</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setNotFoundCode(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#748078] hover:bg-[#F7F9F8]"
            aria-label="Cerrar escáner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {!notFoundCode ? (
            <>
              {cameraError ? (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-center space-y-2">
                  <CameraOff className="w-8 h-8 text-amber-700 mx-auto" />
                  <p className="text-xs text-amber-900">{cameraError}</p>
                </div>
              ) : (
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                  <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-3/4 h-24 border-2 border-[#16A36A] rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  </div>
                  <span className="absolute bottom-2 inset-x-0 text-center text-[11px] text-white/90">
                    Apuntá al código de barras del producto
                  </span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCodeDetected(manualCode);
                }}
                className="space-y-2"
              >
                <label className="block text-xs font-semibold text-[#202824]">
                  O ingresá el código manualmente (ej: 7793704000105)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Código EAN / UPC..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#D4DDD8] text-sm focus:outline-none focus:border-[#16A36A]"
                  />
                  <Button type="submit" size="md">
                    <Search className="w-4 h-4" />
                    Buscar
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <form onSubmit={handleRegisterProduct} className="space-y-3">
              <div className="bg-[#E8F5EE] rounded-xl p-3 text-xs text-[#117A50]">
                No encontramos el código <strong>{notFoundCode}</strong>. Podés registrarlo en el
                catálogo ahora:
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202824] mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Galletitas de Agua"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">Marca *</label>
                  <input
                    type="text"
                    required
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    placeholder="Ej: Criollitas"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">
                    Categoría *
                  </label>
                  <select
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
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
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">Unidad *</label>
                  <select
                    value={newUnitType}
                    onChange={(e) =>
                      setNewUnitType(
                        e.target.value as 'kg' | 'g' | 'l' | 'ml' | 'unidad' | 'pack'
                      )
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

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setNotFoundCode(null)}
                >
                  Volver a escanear
                </Button>
                <Button type="submit" className="flex-1" disabled={saving}>
                  <PlusCircle className="w-4 h-4" />
                  {saving ? 'Guardando...' : 'Registrar'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Card>
    </div>
  );
}
