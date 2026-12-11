import { createContext, useContext, useState, type ReactNode } from 'react';
import { reverseGeocodeArgentina } from '../utils/location';

interface LocationState {
  province: string;
  city: string;
}

interface LocationContextValue {
  province: string;
  city: string;
  locating: boolean;
  setLocation: (province: string, city?: string) => void;
  detectLocation: () => Promise<{ province: string; city: string }>;
}

const STORAGE_KEY = 'pj_user_location_v1';

function loadSavedLocation(): LocationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocationState>;
      if (parsed.province) {
        return { province: parsed.province, city: parsed.city ?? '' };
      }
    }
  } catch {
    // ignore
  }
  return { province: 'Mendoza', city: '' };
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function LocationProvider({ children }: { children: ReactNode }) {
  const initial = loadSavedLocation();
  const [province, setProvince] = useState(initial.province);
  const [city, setCity] = useState(initial.city);
  const [locating, setLocating] = useState(false);

  const setLocation = (nextProvince: string, nextCity = '') => {
    setProvince(nextProvince);
    setCity(nextCity);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ province: nextProvince, city: nextCity })
      );
    } catch {
      // ignore
    }
  };

  const detectLocation = (): Promise<{ province: string; city: string }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Tu navegador no soporta geolocalización.'));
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
            const nextCity = detected.city ?? '';
            setLocation(detected.province, nextCity);
            setLocating(false);
            resolve({ province: detected.province, city: nextCity });
          } catch (err) {
            setLocating(false);
            reject(
              err instanceof Error ? err : new Error('No pudimos determinar tu provincia.')
            );
          }
        },
        () => {
          setLocating(false);
          reject(new Error('Permiso de ubicación denegado. Seleccioná tu provincia manualmente.'));
        },
        { timeout: 8000 }
      );
    });
  };

  return (
    <LocationContext.Provider value={{ province, city, locating, setLocation, detectLocation }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useUserLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useUserLocation debe usarse dentro de LocationProvider');
  return ctx;
}
