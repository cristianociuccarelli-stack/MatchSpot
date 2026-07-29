import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';

// Dashboard Admin divisa in due tab: "Prenotazioni" (tutte le prenotazioni
// del sistema) e "Utenti" (gestione ruoli). Il tab iniziale puo' essere
// passato via query string (?tab=utenti), usato dalla scorciatoia in AdminHome.
export default function AdminDashboard() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') === 'utenti' ? 'utenti' : 'prenotazioni');
  const [prenotazioni, setPrenotazioni] = useState([]);
  const [utenti, setUtenti] = useState([]);
  const [caricamento, setCaricamento] = useState(true);
  const [messaggio, setMessaggio] = useState('');
  const [errore, setErrore] = useState('');

  async function carica() {
    try {
      const [p, u] = await Promise.all([
        api.get('/admin/prenotazioni'),
        api.get('/admin/utenti'),
      ]);
      setPrenotazioni(p.prenotazioni);
      setUtenti(u.utenti);
    } catch (err) {
      setErrore(err.message);
    } finally {
      setCaricamento(false);
    }
  }

  useEffect(() => { carica(); }, []);

  async function cambiaRuolo(id, ruolo) {
    try {
      await api.put(`/admin/utenti/${id}/ruolo`, { ruolo });
      setMessaggio('Ruolo aggiornato!');
      setTimeout(() => setMessaggio(''), 2000);
      carica();
    } catch (err) {
      setErrore(err.message);
    }
  }

  if (caricamento) return <div className="contenuto">Caricamento...</div>;

  return (
    <div className="contenuto">
      <h1>Dashboard Admin</h1>

      <div className="filtri-sport">
        <button className={`filtro-sport ${tab === 'prenotazioni' ? 'attivo' : ''}`} onClick={() => setTab('prenotazioni')}>
          Prenotazioni ({prenotazioni.length})
        </button>
        <button className={`filtro-sport ${tab === 'utenti' ? 'attivo' : ''}`} onClick={() => setTab('utenti')}>
          Utenti ({utenti.length})
        </button>
      </div>

      {errore && <div className="errore-form">{errore}</div>}
      {messaggio && <div style={{ color: 'var(--colore-successo)' }}>{messaggio}</div>}

      {tab === 'prenotazioni' ? (
        prenotazioni.length === 0 ? <p>Nessuna prenotazione nel sistema.</p> : (
          <div className="card">
            <table className="tabella">
              <thead><tr><th>Utente</th><th>Campo</th><th>Sport</th><th>Data</th><th>Orario</th><th>Stato</th></tr></thead>
              <tbody>
                {prenotazioni.map((p) => (
                  <tr key={p.id}>
                    <td>{p.utente_nome} {p.utente_cognome}<br /><small style={{ color: 'var(--colore-testo-secondario)' }}>{p.utente_email}</small></td>
                    <td>{p.campo_nome}</td>
                    <td>{p.sport}</td>
                    <td>{p.data.slice(0, 10)}</td>
                    <td>{p.ora_inizio.slice(0, 5)}</td>
                    <td>{p.stato}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="card">
          <table className="tabella">
            <thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th><th>Cambia ruolo</th></tr></thead>
            <tbody>
              {utenti.map((u) => (
                <tr key={u.id}>
                  <td>{u.nome} {u.cognome}</td>
                  <td>{u.email}</td>
                  <td>{u.ruolo}</td>
                  <td>
                    <select value={u.ruolo} onChange={(e) => cambiaRuolo(u.id, e.target.value)} style={{ width: 140 }}>
                      <option value="utente">utente</option>
                      <option value="gestore">gestore</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
