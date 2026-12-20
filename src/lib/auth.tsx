import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { toLoginEmail } from '@/lib/wali';

export type Role = 'petugas' | 'admin' | 'superadmin' | 'wali' | null;

// Both see the admin screens; what an admin sees there is limited to their level by the database.
export const isAdmin = (r: Role) => r === 'admin' || r === 'superadmin';
type AuthValue = {
  session: Session | null;
  role: Role;
  loading: boolean;
  signIn: (id: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthValue>({
  session: null, role: null, loading: true,
  signIn: async () => null, signOut: async () => {},
});
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  // One lookup per access token: the SIGNED_IN event and signIn() would otherwise race,
  // and a failed duplicate would sign out a perfectly good session.
  const inflight = useRef(new Map<string, Promise<Role>>());

  // Looks up the role for a session; signs out accounts that are neither active staff nor a guardian.
  const resolve = useCallback((s: Session | null): Promise<Role> => {
    const key = s?.access_token;
    const pending = key ? inflight.current.get(key) : undefined;
    if (pending) return pending;

    const run = (async (): Promise<Role> => {
      setSession(s);
      if (!s) { setRole(null); setLoading(false); return null; }
      const { data } = await supabase.rpc('current_app_role');
      if (data !== 'petugas' && data !== 'admin' && data !== 'superadmin' && data !== 'wali') {
        await supabase.auth.signOut(); // deactivated staff, unknown account, or student no longer active
        setSession(null); setRole(null); setLoading(false);
        return null;
      }
      setRole(data); setLoading(false);
      return data;
    })();
    if (key) {
      inflight.current.set(key, run);
      void run.finally(() => inflight.current.delete(key));
    }
    return run;
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { void resolve(s); });
    return () => sub.subscription.unsubscribe();
  }, [resolve]);

  // Resolves only once the role is known, so the caller can navigate straight away.
  // `id` is a staff email or a guardian's NIS.
  const signIn = async (id: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(id), password });
    if (error || !data.session) return 'Email/NIS atau kata sandi/PIN salah.';
    const r = await resolve(data.session);
    return r ? null : 'Akun ini tidak aktif. Hubungi admin sekolah.';
  };
  const signOut = async () => { await supabase.auth.signOut(); };

  return <Ctx.Provider value={{ session, role, loading, signIn, signOut }}>{children}</Ctx.Provider>;
}
