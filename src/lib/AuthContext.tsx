import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";

interface AuthContextType {
  user: User | null;
  signup: (params: { email: string; password: string; name?: string }) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      setUser(data.session?.user ?? null);
      setLoading(false);
    };
    init();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signup: AuthContextType["signup"] = async ({ email, password, name }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: name ? { full_name: name } : undefined,
      },
    });
    if (error) throw error;
    const newUser = data.user ?? null;
    setUser(newUser);

    if (newUser) {
      localStorage.setItem("lastLoginAt", new Date().toISOString());
      const handle =
        name ||
        (newUser.email ? newUser.email.split("@")[0] : `user-${newUser.id.slice(0, 8)}`);
      await supabase.from("ideamatcherdatabase").insert({
        auth_user_id: newUser.id,
        handle,
        plan: "free",
      });
    }
  };

  const login: AuthContextType["login"] = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    setUser(data.user ?? null);
    if (data.user) {
      localStorage.setItem("lastLoginAt", new Date().toISOString());
    }
  };

  const logout: AuthContextType["logout"] = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("lastLoginAt");
    localStorage.removeItem("notifications");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        signup,
        login,
        logout,
        isAuthenticated: !!user,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
