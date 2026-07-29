import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

// Home dedicata all'admin: invece della griglia di campi (che vede l'utente
// normale), mostra un riepilogo generale del sistema, le ultime prenotazioni
// e gli utenti più recenti, con due scorciatoie verso la gestione.
export default function AdminHome() {
  const [stats, setStats] = useState(null);
  const [ultimePrenotazioni, setUltimePrenotazioni] = useState([]);
  const [utentiRecenti, setUtentiRecenti] = useState([]);
  const [errore, setErrore] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      api.get('/admin/stats'),
      api.get('/admin/prenotazioni'),
      api.get('/admin/utenti'),
    ])
      .then(([s, p, u]) => {
        setStats(s);
        setUltimePrenotazioni(p.prenotazioni.slice(0, 5));
        setUtentiRecenti(u.utenti.slice(0, 5));
      })
      .catch((err) => setErrore(err.message));
  }, []);

  if (errore) return <div className="contenuto"><div className="errore-form">{errore}</div></div>;
  if (!stats) return <div className="contenuto">Caricamento...</div>;

  const totaleUtenti = stats.utenti_per_ruolo.reduce((somma, r) => somma + r.totale, 0);
  const prenotazioniInAttesa = (stats.prenotazioni_per_stato.find((r) => r.stato === 'in_attesa') || { totale: 0 }).totale;

  return (
    <div className="contenuto">
      <h1>Panoramica</h1>

      <div className="stat-grid">
        <div className="card">
          <div className="stat-numero">{totaleUtenti}</div>
          <div className="stat-etichetta">Utenti registrati</div>
        </div>
        <div className="card">
          <div className="stat-numero">{stats.totale_campi}</div>
          <div className="stat-etichetta">Campi attivi</div>
        </div>
        <div className="card">
          <div className="stat-numero">{stats.prenotazioni_oggi}</div>
          <div className="stat-etichetta">Prenotazioni oggi</div>
        </div>
        <div className="card">
          <div className="stat-numero">{prenotazioniInAttesa}</div>
          <div className="stat-etichetta">In attesa</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <button className="pulsante" onClick={() => navigate('/admin/gestione?tab=utenti')}>Gestisci utenti</button>
        <button className="pulsante secondario" onClick={() => navigate('/gestore')}>Gestisci campi</button>
      </div>

      <h2>Ultime prenotazioni</h2>
      {ultimePrenotazioni.length === 0 ? <p>Nessuna prenotazione ancora.</p> : (
        <div className="card" style={{ marginBottom: 24 }}>
          <table className="tabella">
            <thead><tr><th>Utente</th><th>Campo</th><th>Data</th><th>Stato</th></tr></thead>
            <tbody>
              {ultimePrenotazioni.map((p) => (
                <tr key={p.id}>
                  <td>{p.utente_nome} {p.utente_cognome}</td>
                  <td>{p.campo_nome}</td>
                  <td>{p.data.slice(0, 10)}</td>
                  <td>{p.stato}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Utenti recenti</h2>
      {utentiRecenti.length === 0 ? <p>Nessun utente ancora.</p> : (
        <div className="card">
          <table className="tabella">
            <thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th></tr></thead>
            <tbody>
              {utentiRecenti.map((u) => (
                <tr key={u.id}>
                  <td>{u.nome}</td>
                  <td>{u.email}</td>
                  <td>{u.ruolo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
