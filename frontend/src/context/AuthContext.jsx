import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';
import { AuthContext } from './authContextDef';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize and subscribe to Supabase authentication state
  useEffect(() => {
    let isMounted = true;

    // Check for existing session on page load / refresh
    const initSession = async () => {
      try {
        if (!isSupabaseConfigured) {
          if (isMounted) setLoading(false);
          return;
        }

        const { data: { session: existingSession }, error } = await supabase.auth.getSession();
        if (error) {
          console.error('[FinTrack Auth] Error restoring session:', error.message);
        }

        if (isMounted) {
          setSession(existingSession);
          setUser(existingSession?.user ?? null);
          setLoading(false);
        }
      } catch (err) {
        console.error('[FinTrack Auth] Unexpected session init error:', err);
        if (isMounted) setLoading(false);
      }
    };

    initSession();

    // Listen for authentication state changes (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, etc.)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (isMounted) {
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        setLoading(false);
      }
    });

    // Cleanup subscription on unmount
    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Register new user with Supabase Auth
  const signUp = useCallback(async ({ email, password, fullName }) => {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: new Error('Supabase is not configured. Please add your credentials in frontend/.env'),
      };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });

      return { data, error };
    } catch (err) {
      return { data: null, error: err };
    }
  }, []);

  // Login existing user with email and password
  const login = useCallback(async ({ email, password }) => {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: new Error('Supabase is not configured. Please add your credentials in frontend/.env'),
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      return { data, error };
    } catch (err) {
      return { data: null, error: err };
    }
  }, []);

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const openLogoutModal = useCallback(() => {
    setIsLogoutModalOpen(true);
  }, []);

  const closeLogoutModal = useCallback(() => {
    setIsLogoutModalOpen(false);
  }, []);

  // Sign out the current user
  const logout = useCallback(async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('[FinTrack Auth] SignOut error:', error.message);
        return { error };
      }
      setUser(null);
      setSession(null);
      return { error: null };
    } catch (err) {
      console.error('[FinTrack Auth] Unexpected sign out error:', err);
      return { error: err };
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      signUp,
      login,
      logout,
      isLogoutModalOpen,
      openLogoutModal,
      closeLogoutModal,
      isConfigured: isSupabaseConfigured,
    }),
    [user, session, loading, signUp, login, logout, isLogoutModalOpen, openLogoutModal, closeLogoutModal]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
