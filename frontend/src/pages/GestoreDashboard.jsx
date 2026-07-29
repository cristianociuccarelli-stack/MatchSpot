import { useEffect, useState } from 'react';
import { api } from '../api';

const SPORT_DISPONIBILI = ['calcio', 'tennis', 'padel', 'basket'];

// Etichette leggibili (iniziale maiuscola) mostrate nel menu a tendina;
// il valore inviato al backend resta minuscolo, come richiesto dallo schema.
const ETICHETTA_SPORT = { calcio: 'Calcio', tennis: 'Tennis', padel: 'Padel', basket: 'Basket' };

// Tipi di superficie ammessi per ciascuno sport, coerenti col mockup di
// riferimento (es. Padel Indoor/Outdoor, Tennis Terra battuta/Cemento/Erba sintetica).
const SUPERFICI_PER_SPORT = {
  calcio: ['Erba naturale', 'Erba sintetica'],
  tennis: ['Terra battuta', 'Cemento', 'Erba sintetica'],
  padel: ['Indoor', 'Outdoor'],
  basket: ['Parquet', 'Cemento', 'Sintetico'],
};

export default function GestoreDashboard() {
  const [campi, setCampi] = useState([]);
  const [prenotazioni, setPrenotazioni] = useState([]);
  const [nuovoCampo, setNuovoCampo] = useState({ nome: '', sport: 'calcio', tipo_superficie: SUPERFICI_PER_SPORT.calcio[0], indirizzo: '', prezzo_orario: '' });
  const [errore, setErrore] = useState('');
  const [messaggio, setMessaggio] = useState('');

  function cambiaSport(sport) {
    setNuovoCampo((prev) => ({ ...prev, sport, tipo_superficie: SUPERFICI_PER_SPORT[sport][0] }));
  }

  async function carica() {
    try {
      const [c, p] = await Promise.all([
        api.get('/campi/gestore/miei'),
        api.get('/prenotazioni/gestore'),
      ]);
      setCampi(c.campi);
      setPrenotazioni(p.prenotazioni);
    } catch (err) {
      setErrore(err.message);
    }
  }

  useEffect(() => { carica(); }, []);

  async function creaCampo(e) {
    e.preventDefault();
    setErrore('');
    setMessaggio('');
    try {
      await api.post('/campi', { ...nuovoCampo, prezzo_orario: Number(nuovoCampo.prezzo_orario) || 0 });
      setMessaggio('Campo creato con successo');
      setNuovoCampo({ nome: '', sport: 'calcio', tipo_superficie: SUPERFICI_PER_SPORT.calcio[0], indirizzo: '', prezzo_orario: '' });
      carica();
    } catch (err) {
      setErrore(err.message);
    }
  }

  async function aggiornaStato(id, stato) {
    try {
      await api.put(`/prenotazioni/${id}/stato`, { stato });
      carica();
    } catch (err) {
      setErrore(err.message);
    }
  }

  const inAttesa = prenotazioni.filter((p) => p.stato === 'in_attesa');
  const altre = prenotazioni.filter((p) => p.stato !== 'in_attesa');

  return (
    <div className="contenuto">
      <h1>Dashboard Gestore</h1>
      {errore && <div className="errore-form">{errore}</div>}
      {messaggio && <div style={{ color: 'var(--colore-successo)' }}>{messaggio}</div>}

      <div className="griglia-card" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
        <div className="card">
          <h3>Aggiungi un nuovo campo</h3>
          <form className="form" onSubmit={creaCampo}>
            <input placeholder="Nome campo" value={nuovoCampo.nome} onChange={(e) => setNuovoCampo({ ...nuovoCampo, nome: e.target.value })} required />
            <select value={nuovoCampo.sport} onChange={(e) => cambiaSport(e.target.value)}>
              {SPORT_DISPONIBILI.map((s) => <option key={s} value={s}>{ETICHETTA_SPORT[s]}</option>)}
            </select>
            <select value={nuovoCampo.tipo_superficie} onChange={(e) => setNuovoCampo({ ...nuovoCampo, tipo_superficie: e.target.value })}>
              {SUPERFICI_PER_SPORT[nuovoCampo.sport].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input placeholder="Indirizzo" value={nuovoCampo.indirizzo} onChange={(e) => setNuovoCampo({ ...nuovoCampo, indirizzo: e.target.value })} required />
            <input type="number" step="0.01" placeholder="Prezzo orario (EUR)" value={nuovoCampo.prezzo_orario} onChange={(e) => setNuovoCampo({ ...nuovoCampo, prezzo_orario: e.target.value })} />
            <button className="pulsante" type="submit">Crea campo</button>
          </form>
        </div>

        <div className="card">
          <h3>I miei campi</h3>
          {campi.length === 0 ? <p>Nessun campo creato.</p> : (
            <ul style={{ paddingLeft: 18 }}>
              {campi.map((c) => (
                <li key={c.id}>{c.nome} &middot; {ETICHETTA_SPORT[c.sport] || c.sport} &middot; {Number(c.prezzo_orario).toFixed(2)} EUR/ora</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <h2 style={{ marginTop: 32 }}>Richieste da confermare ({inAttesa.length})</h2>
      {inAttesa.length === 0 ? <p>Nessuna richiesta in sospeso.</p> : (
        <div className="card">
          <table className="tabella">
            <thead><tr><th>Cliente</th><th>Campo</th><th>Data</th><th>Orario</th><th></th></tr></thead>
            <tbody>
              {inAttesa.map((p) => (
                <tr key={p.id}>
                  <td>{p.utente_nome} {p.utente_cognome}<br /><small style={{ color: 'var(--colore-testo-secondario)' }}>{p.utente_email}</small></td>
                  <td>{p.campo_nome}</td>
                  <td>{p.data.slice(0, 10)}</td>
                  <td>{p.ora_inizio.slice(0, 5)}</td>
                  <td style={{ display: 'flex', gap: 8 }}>
                    <button className="pulsante" onClick={() => aggiornaStato(p.id, 'confermata')}>Conferma</button>
                    <button className="pulsante pericolo" onClick={() => aggiornaStato(p.id, 'rifiutata')}>Rifiuta</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: 32 }}>Storico prenotazioni</h2>
      {altre.length === 0 ? <p>Nessuna prenotazione in storico.</p> : (
        <div className="card">
          <table className="tabella">
            <thead><tr><th>Cliente</th><th>Campo</th><th>Data</th><th>Orario</th><th>Stato</th></tr></thead>
            <tbody>
              {altre.map((p) => (
                <tr key={p.id}>
                  <td>{p.utente_nome} {p.utente_cognome}</td>
                  <td>{p.campo_nome}</td>
                  <td>{p.data.slice(0, 10)}</td>
                  <td>{p.ora_inizio.slice(0, 5)}</td>
                  <td>{p.stato}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
