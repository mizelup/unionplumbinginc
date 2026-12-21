import { createContext } from 'react';
import type { User } from '../types/auth';

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User) => void; // para refrescar el nombre en el menú después de editar el perfil
}

export const AuthContext = createContext<AuthContextValue | null>(null);
