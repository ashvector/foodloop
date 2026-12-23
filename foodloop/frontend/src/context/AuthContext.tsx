import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import type { User, UserRole } from "../types";

interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  role: Exclude<UserRole, "admin">;
  organisation_name?: string;
  locality?: string;
  fssai_license_number?: string;
  fssai_declaration_accepted?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterInput) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const token = localStorage.getItem("foodloop_access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: User }>("/auth/me");
      setUser(data.user);
    } catch {
      localStorage.removeItem("foodloop_access_token");
      localStorage.removeItem("foodloop_refresh_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshUser();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await apiRequest<{
      user: User;
      access_token: string;
      refresh_token: string;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem("foodloop_access_token", data.access_token);
    localStorage.setItem("foodloop_refresh_token", data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: RegisterInput): Promise<User> => {
    const data = await apiRequest<{
      user: User;
      access_token: string;
      refresh_token: string;
    }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    localStorage.setItem("foodloop_access_token", data.access_token);
    localStorage.setItem("foodloop_refresh_token", data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("foodloop_access_token");
    localStorage.removeItem("foodloop_refresh_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
