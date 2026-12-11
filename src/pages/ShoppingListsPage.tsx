import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Minus,
  Plus,
  Share2,
  ShoppingCart,
  Store as StoreIcon,
  Trash2,
  AlertCircle,
  Search,
  Sparkles,
  CreditCard,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  createShoppingList,
  deleteShoppingList,
  saveShoppingListItems,
} from '../services/dataService';
import { ARGENTINE_BANK_PROMOS, applyBankPromo } from '../utils/bankPromos';
import { compareShoppingCart } from '../utils/comparison';
import { formatARS, formatPresentation } from '../utils/formatters';
import { shoppingListNameSchema } from '../utils/validation';
import { Button, Card, EmptyState } from '../components/ui/Primitives';

export function ShoppingListsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { shoppingLists, products, stores, prices } = useCatalog();

  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [creatingList, setCreatingList] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [compareMode, setCompareMode] = useState<'single' | 'multi'>('single');
  const [convenienceWeight, setConvenienceWeight] = useState(0.5);
  const [selectedPromoId, setSelectedPromoId] = useState('none');

  const activeList =
    shoppingLists.find((l) => l.id === selectedListId) ?? shoppingLists[0] ?? null;

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const searchResults = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => `${p.name} ${p.brand}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [products, productSearch]);

  const comparison = useMemo(() => {
    if (!activeList || activeList.items.length === 0) return null;
    return compareShoppingCart(activeList.items, products, stores, prices, convenienceWeight);
  }, [activeList, products, stores, prices, convenienceWeight]);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = shoppingListNameSchema.safeParse(newListName);
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Nombre inválido', 'error');
      return;
    }
    try {
      const created = await createShoppingList(user?.id ?? 'demo-user', parsed.data);
      await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
      setSelectedListId(created.id);
      setNewListName('');
      setCreatingList(false);
      showToast('Lista creada', 'success');
    } catch {
      showToast('No se pudo crear la lista', 'error');
    }
  };

  const handleDeleteList = async (listId: string) => {
    await deleteShoppingList(listId);
    await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
    setSelectedListId(null);
    showToast('Lista eliminada', 'info');
  };

  const updateItems = async (nextItems: NonNullable<typeof activeList>['items']) => {
    if (!activeList) return;
    await saveShoppingListItems(activeList.id, nextItems);
    await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
  };

  const handleAddProduct = async (productId: string) => {
    if (!activeList) {
      const created = await createShoppingList(user?.id ?? 'demo-user', 'Mi lista');
      await saveShoppingListItems(created.id, [
        {
          id: `li-${Date.now()}`,
          shopping_list_id: created.id,
          product_id: productId,
          quantity: 1,
          purchased: false,
        },
      ]);
      await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
      setSelectedListId(created.id);
      setProductSearch('');
      showToast('Producto agregado', 'success');
      return;
    }

    const existing = activeList.items.find((i) => i.product_id === productId);
    const nextItems = existing
      ? activeList.items.map((i) =>
          i.product_id === productId ? { ...i, quantity: i.quantity + 1 } : i
        )
      : [
          ...activeList.items,
          {
            id: `li-${Date.now()}`,
            shopping_list_id: activeList.id,
            product_id: productId,
            quantity: 1,
            purchased: false,
          },
        ];
    await updateItems(nextItems);
    setProductSearch('');
    showToast('Producto agregado a la lista', 'success');
  };

  const handleShareList = async () => {
    if (!activeList) return;
    const lines = activeList.items.map((item) => {
      const p = productMap.get(item.product_id);
      return `• ${item.quantity}x ${p ? `${p.name} (${p.brand})` : 'Producto'}${
        item.notes ? ` — ${item.notes}` : ''
      }`;
    });
    const bestInfo = comparison?.bestSingleStore
      ? `\nMejor opción estimada: ${comparison.bestSingleStore.store.name} (${formatARS(
          comparison.bestSingleStore.totalEstimated
        )})`
      : '';
    const text = `Lista "${activeList.name}" en PRECIO JUSTO:\n${lines.join('\n')}${bestInfo}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: activeList.name, text });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(text);
    showToast('Lista copiada al portapapeles para compartir', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#202824]">Mi lista de compras</h1>
          <p className="text-xs text-[#748078]">
            Compará tu carrito completo entre supermercados y optimizá tu ahorro
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setCreatingList((v) => !v)}>
          <Plus className="w-4 h-4" />
          Nueva lista
        </Button>
      </div>

      {/* Selector de listas guardadas */}
      {shoppingLists.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {shoppingLists.map((list) => (
            <button
              key={list.id}
              type="button"
              onClick={() => setSelectedListId(list.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                activeList?.id === list.id
                  ? 'bg-[#16A36A] border-[#16A36A] text-white'
                  : 'bg-white border-[#E5EBE7] text-[#202824]'
              }`}
            >
              {list.name} ({list.items.length})
            </button>
          ))}
        </div>
      )}

      {creatingList && (
        <Card className="p-4">
          <form onSubmit={handleCreateList} className="flex gap-2">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="Nombre de la lista (ej: Asado domingo)"
              className="flex-1 px-3.5 py-2 rounded-xl border border-[#D4DDD8] text-sm"
              autoFocus
            />
            <Button type="submit" size="sm">
              Crear
            </Button>
          </form>
        </Card>
      )}

      {/* Buscador rápido para agregar productos */}
      <Card className="p-3.5 space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[#748078] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Agregar producto a la lista (ej: leche, yerba, fideos)..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F7F9F8] border border-[#E5EBE7] text-sm focus:outline-none focus:border-[#16A36A]"
          />
        </div>
        {searchResults.length > 0 && (
          <div className="divide-y divide-[#F0F4F1] border border-[#E5EBE7] rounded-xl overflow-hidden bg-white">
            {searchResults.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleAddProduct(p.id)}
                className="w-full px-3 py-2.5 text-left flex items-center justify-between hover:bg-[#F7F9F8] cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#202824]">{p.name}</p>
                  <p className="text-xs text-[#748078]">
                    {p.brand} · {formatPresentation(p.quantity, p.unit_type)}
                  </p>
                </div>
                <Plus className="w-4 h-4 text-[#16A36A]" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {!activeList || activeList.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="w-6 h-6" />}
          title="Tu lista está vacía"
          description="Buscá productos arriba o agregalos desde el catálogo para comparar cuánto cuesta tu compra en cada comercio."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Ítems de la lista */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#202824]">
                Productos en {activeList.name}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareList}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#117A50] px-2.5 py-1.5 rounded-lg bg-[#E8F5EE] cursor-pointer"
                >
                  {typeof navigator.share === 'function' ? (
                    <Share2 className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Compartir
                </button>
                {shoppingLists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteList(activeList.id)}
                    className="p-1.5 rounded-lg text-[#748078] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Eliminar lista"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {activeList.items.map((item) => {
                const prod = productMap.get(item.product_id);
                if (!prod) return null;
                return (
                  <Card
                    key={item.id}
                    className={`p-3 flex flex-col gap-2 ${item.purchased ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateItems(
                            activeList.items.map((i) =>
                              i.id === item.id ? { ...i, purchased: !i.purchased } : i
                            )
                          )
                        }
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                          item.purchased
                            ? 'bg-[#16A36A] border-[#16A36A] text-white'
                            : 'border-[#D4DDD8] bg-white'
                        }`}
                        aria-label="Marcar como comprado"
                      >
                        {item.purchased && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-semibold truncate ${
                            item.purchased ? 'line-through text-[#748078]' : 'text-[#202824]'
                          }`}
                        >
                          {prod.name}
                        </p>
                        <p className="text-xs text-[#748078]">
                          {prod.brand} · {formatPresentation(prod.quantity, prod.unit_type)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateItems(
                              item.quantity <= 1
                                ? activeList.items.filter((i) => i.id !== item.id)
                                : activeList.items.map((i) =>
                                    i.id === item.id ? { ...i, quantity: i.quantity - 1 } : i
                                  )
                            )
                          }
                          className="w-8 h-8 rounded-lg bg-[#F7F9F8] border border-[#E5EBE7] flex items-center justify-center cursor-pointer"
                          aria-label="Disminuir cantidad"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateItems(
                              activeList.items.map((i) =>
                                i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
                              )
                            )
                          }
                          className="w-8 h-8 rounded-lg bg-[#F7F9F8] border border-[#E5EBE7] flex items-center justify-center cursor-pointer"
                          aria-label="Aumentar cantidad"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={item.notes ?? ''}
                      onChange={(e) =>
                        updateItems(
                          activeList.items.map((i) =>
                            i.id === item.id ? { ...i, notes: e.target.value } : i
                          )
                        )
                      }
                      placeholder="Nota opcional (ej: sin TACC, marca alternativa)..."
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-[#F7F9F8] border border-transparent focus:border-[#D4DDD8] focus:outline-none text-[#748078]"
                    />
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Comparador de carrito */}
          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-sm font-bold text-[#202824]">Comparador de compra completa</h2>

            {comparison && (
              <>
                {/* Recomendación inteligente */}
                <Card className="p-4 bg-[#E8F5EE] border-[#16A36A]/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#117A50]">
                      <Sparkles className="w-4 h-4" />
                      Recomendación según tu preferencia
                    </span>
                    {comparison.potentialSavingsVsWorstSingle > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#16A36A] text-white">
                        Ahorrás hasta {formatARS(comparison.potentialSavingsVsWorstSingle)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#202824]">{comparison.recommendationReason}</p>

                  {/* Slider comodidad vs ahorro */}
                  <div className="pt-2">
                    <div className="flex justify-between text-[11px] font-medium text-[#117A50] mb-1">
                      <span>Priorizar máximo ahorro</span>
                      <span>Priorizar comodidad (1 comercio)</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={convenienceWeight}
                      onChange={(e) => setConvenienceWeight(Number(e.target.value))}
                      className="w-full accent-[#16A36A] cursor-pointer"
                    />
                  </div>

                  {/* Simulador de promoción bancaria / billetera */}
                  <div className="pt-2 border-t border-[#16A36A]/20">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#117A50] mb-1">
                      <CreditCard className="w-3.5 h-3.5" />
                      Simular promo bancaria / billetera virtual
                    </label>
                    <select
                      value={selectedPromoId}
                      onChange={(e) => setSelectedPromoId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#D4DDD8] text-xs font-medium text-[#202824]"
                    >
                      {ARGENTINE_BANK_PROMOS.map((promo) => (
                        <option key={promo.id} value={promo.id}>
                          {promo.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </Card>

                {/* Selector Modalidad A vs Modalidad B */}
                <div className="grid grid-cols-2 gap-2 bg-white p-1 rounded-2xl border border-[#E5EBE7]">
                  <button
                    type="button"
                    onClick={() => setCompareMode('single')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      compareMode === 'single'
                        ? 'bg-[#16A36A] text-white'
                        : 'text-[#748078] hover:text-[#202824]'
                    }`}
                  >
                    A. Todo en 1 comercio
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareMode('multi')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      compareMode === 'multi'
                        ? 'bg-[#16A36A] text-white'
                        : 'text-[#748078] hover:text-[#202824]'
                    }`}
                  >
                    B. Combinar comercios
                  </button>
                </div>

                {compareMode === 'single' ? (
                  <div className="space-y-2.5">
                    {comparison.singleStoreOptions.map((opt, idx) => {
                      const bestTotal = comparison.bestSingleStore?.totalEstimated ?? 0;
                      const diff =
                        opt.isComplete && comparison.bestSingleStore?.isComplete
                          ? opt.totalEstimated - bestTotal
                          : 0;
                      const promoApplied = applyBankPromo(opt.totalEstimated, selectedPromoId);

                      return (
                        <Card
                          key={opt.store.id}
                          className={`p-4 space-y-2 ${
                            idx === 0 && opt.isComplete
                              ? 'border-2 border-[#16A36A] bg-[#F4FBF7]'
                              : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <StoreIcon className="w-4 h-4 text-[#16A36A]" />
                                <h3 className="text-sm font-bold text-[#202824]">
                                  {opt.store.name}
                                </h3>
                              </div>
                              <p className="text-xs text-[#748078] mt-0.5">
                                {opt.coveredItemsCount} de{' '}
                                {opt.coveredItemsCount + opt.missingItems.length} productos con
                                precio
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-bold text-[#202824]">
                                {formatARS(promoApplied.finalTotal)}
                              </p>
                              {promoApplied.discountAmount > 0 && (
                                <p className="text-[11px] font-semibold text-[#16A36A]">
                                  Con promo (-{formatARS(promoApplied.discountAmount)})
                                </p>
                              )}
                              {diff > 0 && (
                                <p className="text-xs font-medium text-red-600">
                                  +{formatARS(diff)} vs mejor
                                </p>
                              )}
                            </div>
                          </div>

                          {opt.missingItems.length > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-900 flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                              <div>
                                <strong>Sin precio disponible en este comercio:</strong>{' '}
                                {opt.missingItems.map((m) => m.product.name).join(', ')}.
                              </div>
                            </div>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(() => {
                      const multiPromo = applyBankPromo(
                        comparison.multiStoreTotal,
                        selectedPromoId
                      );
                      return (
                        <Card className="p-4 border-2 border-[#16A36A] bg-[#F4FBF7] flex items-center justify-between">
                          <div>
                            <span className="text-xs font-semibold text-[#117A50]">
                              Total combinando {comparison.multiStoreAllocations.length} comercios
                            </span>
                            <p className="text-2xl font-bold text-[#202824]">
                              {formatARS(multiPromo.finalTotal)}
                            </p>
                            {multiPromo.discountAmount > 0 && (
                              <p className="text-xs font-semibold text-[#16A36A]">
                                Reintegro estimado: -{formatARS(multiPromo.discountAmount)}
                              </p>
                            )}
                          </div>
                          {comparison.potentialSavingsVsBestSingle > 0 && (
                            <div className="text-right">
                              <span className="text-xs text-[#748078] block">Ahorro extra</span>
                              <span className="text-sm font-bold text-[#16A36A]">
                                -{formatARS(comparison.potentialSavingsVsBestSingle)}
                              </span>
                            </div>
                          )}
                        </Card>
                      );
                    })()}

                    {comparison.multiStoreAllocations.map((alloc) => (
                      <Card key={alloc.store.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between border-b border-[#F0F4F1] pb-2">
                          <h3 className="text-sm font-bold text-[#202824]">{alloc.store.name}</h3>
                          <span className="text-sm font-bold text-[#117A50]">
                            {formatARS(alloc.subtotal)}
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-xs">
                          {alloc.items.map((entry) => (
                            <li
                              key={entry.item.id}
                              className="flex items-center justify-between text-[#202824]"
                            >
                              <span>
                                {entry.item.quantity}x {entry.product.name}
                              </span>
                              <span className="font-semibold">{formatARS(entry.subtotal)}</span>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    ))}

                    {comparison.multiStoreMissingItems.length > 0 && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                        <strong>Productos sin precio en ningún comercio:</strong>{' '}
                        {comparison.multiStoreMissingItems.map((m) => m.product.name).join(', ')}.
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
