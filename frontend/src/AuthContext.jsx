import { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken, getToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [utente, setUtente] = useState(null);
  const [caricamento, setCaricamento] = useState(true);

  useEffect(() => {
    async function ripristinaSessione() {
      if (getToken()) {
        try {
          const dati = await api.get('/auth/me');
          setUtente(dati.utente);
        } catch {
          setToken(null);
        }
      }
      setCaricamento(false);
    }
    ripristinaSessione();
  }, []);

  function login(token, datiUtente) {
    setToken(token);
    setUtente(datiUtente);
  }

  function logout() {
    setToken(null);
    setUtente(null);
  }

  return (
    <AuthContext.Provider value={{ utente, setUtente, login, logout, caricamento }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
