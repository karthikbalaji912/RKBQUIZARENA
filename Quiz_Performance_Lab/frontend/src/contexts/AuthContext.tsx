import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { initSupabaseClient } from '../services/supabaseClient';
import type { AppUser } from '../types/quiz';

interface AuthContextValue {
  session: Session | null;
  authUser: User | null;
  profile: AppUser | null;
  loading: boolean;
  authConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ needsEmailConfirm: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(false);

  const loadProfile = useCallback(async () => {
    const sb = await initSupabaseClient();
    if (!sb) {
      setProfile(null);
      return;
    }
    const { data, error } = await sb.rpc('get_my_profile');
    if (!error && data) {
      setProfile(data as AppUser);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    (async () => {
      try {
        const sb = await initSupabaseClient();
        if (!mounted) return;
        setAuthConfigured(Boolean(sb));

        if (sb) {
          const { data } = await sb.auth.getSession();
          if (!mounted) return;
          setSession(data.session);
          setAuthUser(data.session?.user ?? null);
          if (data.session?.user) {
            await loadProfile();
          }

          const listener = sb.auth.onAuthStateChange(async (_event, nextSession) => {
            setSession(nextSession);
            setAuthUser(nextSession?.user ?? null);
            if (nextSession?.user) {
              await loadProfile();
            } else {
              setProfile(null);
            }
          });
          subscription = listener.data.subscription;
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    const sb = await initSupabaseClient();
    if (!sb) throw new Error('Authentication service is currently unavailable.');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await loadProfile();
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    const sb = await initSupabaseClient();
    if (!sb) throw new Error('Authentication service is currently unavailable.');
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
      },
    });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }
    const needsEmailConfirm = !data.session;
    if (data.session) {
      await loadProfile();
    }
    return { needsEmailConfirm };
  };

  const resetPassword = async (email: string) => {
    const sb = await initSupabaseClient();
    if (!sb) throw new Error('Authentication service is currently unavailable.');
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw error;
  };

  const signOut = async () => {
    const sb = await initSupabaseClient();
    if (sb) await sb.auth.signOut();
    setSession(null);
    setAuthUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        authUser,
        profile,
        loading,
        authConfigured,
        signIn,
        signUp,
        resetPassword,
        signOut,
        refreshProfile: loadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
