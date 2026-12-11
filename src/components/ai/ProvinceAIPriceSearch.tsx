import { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  MapPin,
  Navigation,
  Sparkles,
  Store as StoreIcon,
} from 'lucide-react';
import { aiService, type AIProvinceSearchResult } from '../../services/aiService';
import { ARGENTINE_PROVINCES, reverseGeocodeArgentina } from '../../utils/location';
import { formatARS } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { Button, Card } from '../ui/Primitives';

export function ProvinceAIPriceSearch({ initialQuery = '' }: { initialQuery?: string }) {
  const { showToast } = useToast();
  const [query, setQuery] = useState(initialQuery);
  const [province, setProvince] = useState<string>('Buenos Aires');
  const [city, setCity] = useState<string>('');
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<AIProvinceSearchResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'unconfigured' | 'error';
    text: string;
  } | null>(null);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Tu navegador no soporta geolocalización.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const detected = await reverseGeocodeArgentina(
            pos.coords.latitude,
            pos.coords.longitude
          );
          setProvince(detected.province);
          setCity(detected.city ?? '');
          showToast(
            `Ubicación detectada: ${detected.city ? `${detected.city}, ` : ''}${detected.province}`,
            'success'
          );
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'No pudimos detectar tu provincia',
            'error'
          );
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        showToast('Permiso de ubicación denegado. Seleccioná tu provincia manualmente.', 'info');
      },
      { timeout: 8000 }
    );
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuery = query.trim();
    if (cleanQuery.length < 2) {
      showToast('Escribí el nombre del producto a buscar.', 'error');
      return;
    }

    setSearching(true);
    setStatusMessage(null);
    setResult(null);

    const response = await aiService.searchProvincePrices({
      query: cleanQuery,
      province,
      city: city.trim() || undefined,
    });

    setSearching(false);

    if (response.status === 'unconfigured') {
      setStatusMessage({
        type: 'unconfigured',
        text:
          response.message ??
          'Configurá GEMINI_API_KEY en Vercel para habilitar la búsqueda con IA.',
      });
      return;
    }

    if (response.status === 'error' || !response.data) {
      setStatusMessage({
        type: 'error',
        text: response.message ?? 'No se pudo completar la búsqueda.',
      });
      return;
    }

    setResult(response.data);
  };

  return (
    <Card className="p-4 sm:p-5 border-[#16A36A]/30 bg-gradient-to-br from-white to-[#F4FBF7] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#202824]">
              Buscar precios con IA en tu provincia
            </h2>
            <p className="text-xs text-[#748078]">
              Consulta web en tiempo real según tu ubicación en Argentina
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleDetectLocation}
          disabled={locating}
        >
          <Navigation className="w-3.5 h-3.5" />
          {locating ? 'Detectando...' : 'Usar mi ubicación'}
        </Button>
      </div>

      <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Producto (ej: Yerba Playadito 1 kg)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D4DDD8] text-sm focus:outline-none focus:border-[#16A36A]"
          />
        </div>

        <div className="sm:col-span-4 relative">
          <MapPin className="w-4 h-4 text-[#16A36A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={province}
            onChange={(e) => {
              setProvince(e.target.value);
              setCity('');
            }}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-[#D4DDD8] text-sm focus:outline-none focus:border-[#16A36A]"
          >
            {ARGENTINE_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <Button type="submit" className="w-full" disabled={searching}>
            <Sparkles className="w-4 h-4" />
            {searching ? 'Buscando...' : 'Buscar con IA'}
          </Button>
        </div>
      </form>

      {city && (
        <p className="text-xs text-[#117A50] font-medium">
          Localidad detectada: {city}, {province}
        </p>
      )}

      {statusMessage && (
        <div
          className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
            statusMessage.type === 'unconfigured'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {result && (
        <div className="space-y-3 pt-2 border-t border-[#E5EBE7]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
              Referencia web encontrada por IA (verificar en góndola)
            </span>
            <span className="text-xs text-[#748078]">
              {result.city ? `${result.city}, ` : ''}
              {result.province}
            </span>
          </div>

          <p className="text-xs text-[#202824]">{result.summary}</p>

          {result.findings.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {result.findings.map((item, idx) => (
                <div
                  key={`${item.store}-${idx}`}
                  className="bg-white rounded-xl border border-[#E5EBE7] p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#117A50] flex items-center gap-1">
                      <StoreIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.store}</span>
                    </p>
                    <p className="text-xs font-medium text-[#202824] mt-0.5 line-clamp-2">
                      {item.productTitle}
                    </p>
                    {item.notes && (
                      <p className="text-[11px] text-[#748078] mt-0.5">{item.notes}</p>
                    )}
                  </div>
                  {typeof item.priceArs === 'number' && item.priceArs > 0 && (
                    <span className="text-sm font-bold text-[#202824] shrink-0">
                      {formatARS(item.priceArs)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {result.sources.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-[#748078]">Fuentes consultadas:</p>
              <div className="flex flex-wrap gap-2">
                {result.sources.slice(0, 5).map((src, i) => (
                  <a
                    key={`${src.url}-${i}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#117A50] bg-white border border-[#D4DDD8] px-2.5 py-1 rounded-lg hover:border-[#16A36A]"
                  >
                    <span className="truncate max-w-[180px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
