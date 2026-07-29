// api.js
// Piccolo helper centralizzato per parlare con il backend REST.
// Tiene il token JWT in localStorage e lo allega automaticamente
// alle richieste che lo richiedono.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

function getToken() {
  return localStorage.getItem('matchspot_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('matchspot_token', token);
  else localStorage.removeItem('matchspot_token');
}

async function richiesta(metodo, percorso, corpo) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const risposta = await fetch(`${API_URL}${percorso}`, {
    method: metodo,
    headers,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

  const dati = await risposta.json().catch(() => ({}));
  if (!risposta.ok) {
    throw new Error(dati.errore || 'Errore di comunicazione con il server');
  }
  return dati;
}

export const api = {
  get: (percorso) => richiesta('GET', percorso),
  post: (percorso, corpo) => richiesta('POST', percorso, corpo),
  put: (percorso, corpo) => richiesta('PUT', percorso, corpo),
};

export { getToken };
