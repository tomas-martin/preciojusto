import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile } from '../types/domain';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  isDemoAuth: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    full_name: string;
    location: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (
    updates: Partial<Pick<Profile, 'full_name' | 'location' | 'avatar_url'>>
  ) => Promise<void>;
  enterDemoSession: (asAdmin?: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const DEMO_USER_KEY = 'pj_demo_auth_user_v1';

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirmá tu correo electrónico desde el enlace que te enviamos antes de ingresar.';
  }
  if (lower.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con ese correo.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Demasiados intentos seguidos. Esperá un momento y volvé a probar.';
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      try {
        const saved = localStorage.getItem(DEMO_USER_KEY);
        if (saved) setUser(JSON.parse(saved) as Profile);
      } catch {
        // ignore
      }
      setLoading(false);
      return;
    }

    let active = true;

    const loadProfile = async (
      userId: string,
      email: string,
      meta?: Record<string, unknown>
    ) => {
      const { data } = await supabase!
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;

      if (data) {
        setUser(data as Profile);
      } else {
        const fallbackName =
          (typeof meta?.full_name === 'string' && meta.full_name) || email.split('@')[0];
        const fallbackLocation =
          (typeof meta?.location === 'string' && meta.location) || 'Argentina';

        // Intentar crear la fila si aún no existe en profiles
        const { data: created } = await supabase!
          .from('profiles')
          .upsert({
            id: userId,
            full_name: fallbackName,
            email,
            location: fallbackLocation,
          })
          .select()
          .maybeSingle();

        if (!active) return;

        setUser(
          (created as Profile | null) ?? {
            id: userId,
            full_name: fallbackName,
            email,
            location: fallbackLocation,
            reputation: 0,
            role: 'user',
            created_at: new Date().toISOString(),
          }
        );
      }
      setLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session?.user) {
        loadProfile(
          session.user.id,
          session.user.email ?? '',
          session.user.user_metadata as Record<string, unknown>
        );
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(
          session.user.id,
          session.user.email ?? '',
          session.user.user_metadata as Record<string, unknown>
        );
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      const demoUser: Profile = {
        id: 'demo-user',
        full_name: email.split('@')[0],
        email,
        location: 'CABA, Argentina',
        reputation: 55,
        role: email.toLowerCase().includes('admin') ? 'admin' : 'user',
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(translateAuthError(error.message));
  };

  const signUp = async (input: {
    email: string;
    password: string;
    full_name: string;
    location: string;
  }) => {
    if (!isSupabaseConfigured || !supabase) {
      const demoUser: Profile = {
        id: 'demo-user',
        full_name: input.full_name,
        email: input.email,
        location: input.location,
        reputation: 0,
        role: 'user',
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
      return { needsEmailConfirmation: false };
    }

    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { full_name: input.full_name, location: input.location },
      },
    });
    if (error) throw new Error(translateAuthError(error.message));

    return { needsEmailConfirmation: !data.session };
  };

  const sendPasswordReset = async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('La recuperación por correo requiere configurar Supabase Auth.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/perfil`,
    });
    if (error) throw new Error(translateAuthError(error.message));
  };

  const signOut = async () => {
    if (!isSupabaseConfigured || !supabase) {
      localStorage.removeItem(DEMO_USER_KEY);
      setUser(null);
      return;
    }
    await supabase.auth.signOut();
    setUser(null);
  };

  const updateProfile = async (
    updates: Partial<Pick<Profile, 'full_name' | 'location' | 'avatar_url'>>
  ) => {
    if (!user) return;
    if (!isSupabaseConfigured || !supabase) {
      const next = { ...user, ...updates };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(next));
      setUser(next);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email: user.email,
        full_name: updates.full_name ?? user.full_name,
        location: updates.location ?? user.location,
        avatar_url: updates.avatar_url !== undefined ? updates.avatar_url : user.avatar_url,
      })
      .select()
      .single();
    if (error) throw new Error(translateAuthError(error.message));
    setUser(data as Profile);
  };

  const enterDemoSession = (asAdmin = false) => {
    const demoUser: Profile = {
      id: 'demo-user',
      full_name: asAdmin ? 'Admin Demo' : 'Camila López (Demo)',
      email: asAdmin ? 'admin@preciojusto.demo' : 'camila@preciojusto.demo',
      location: 'CABA, Argentina',
      reputation: asAdmin ? 200 : 62,
      role: asAdmin ? 'admin' : 'user',
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
    setUser(demoUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoAuth: !isSupabaseConfigured,
        signIn,
        signUp,
        sendPasswordReset,
        signOut,
        updateProfile,
        enterDemoSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
