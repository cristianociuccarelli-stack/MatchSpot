import { useEffect, useState } from 'react';
import { api } from '../api';

const ETICHETTE_STATO = {
  in_attesa: { testo: 'In attesa', colore: 'var(--colore-attesa)' },
  confermata: { testo: 'Confermata', colore: 'var(--colore-successo)' },
  rifiutata: { testo: 'Rifiutata', colore: 'var(--colore-errore)' },
  annullata: { testo: 'Annullata', colore: 'var(--colore-testo-secondario)' },
};

function oggiISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function MiePrenotazioni() {
  const [prenotazioni, setPrenotazioni] = useState([]);
  const [errore, setErrore] = useState('');
  const [tab, setTab] = useState('prossime'); // 'prossime' | 'passate'

  async function carica() {
    try {
      const dati = await api.get('/prenotazioni/mie');
      setPrenotazioni(dati.prenotazioni);
    } catch (err) {
      setErrore(err.message);
    }
  }

  useEffect(() => { carica(); }, []);

  async function annulla(id) {
    try {
      await api.put(`/prenotazioni/${id}/annulla`, {});
      carica();
    } catch (err) {
      setErrore(err.message);
    }
  }

  const oggi = oggiISO();
  const prossime = prenotazioni.filter((p) => p.data.slice(0, 10) >= oggi);
  const passate = prenotazioni.filter((p) => p.data.slice(0, 10) < oggi);
  const elencoVisibile = tab === 'prossime' ? prossime : passate;

  return (
    <div className="contenuto">
      <h1>Le mie prenotazioni</h1>

      <div className="filtri-sport">
        <button className={`filtro-sport ${tab === 'prossime' ? 'attivo' : ''}`} onClick={() => setTab('prossime')}>
          Prossime ({prossime.length})
        </button>
        <button className={`filtro-sport ${tab === 'passate' ? 'attivo' : ''}`} onClick={() => setTab('passate')}>
          Passate ({passate.length})
        </button>
      </div>

      {errore && <div className="errore-form">{errore}</div>}
      {elencoVisibile.length === 0 ? (
        <p>{tab === 'prossime' ? 'Nessuna prenotazione in programma.' : 'Nessuna prenotazione passata.'}</p>
      ) : (
        <div className="card">
          <table className="tabella">
            <thead>
              <tr>
                <th>Campo</th>
                <th>Sport</th>
                <th>Data</th>
                <th>Orario</th>
                <th>Stato</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {elencoVisibile.map((p) => (
                <tr key={p.id}>
                  <td>{p.campo_nome}</td>
                  <td>{p.sport}</td>
                  <td>{p.data.slice(0, 10)}</td>
                  <td>{p.ora_inizio.slice(0, 5)} - {p.ora_fine.slice(0, 5)}</td>
                  <td style={{ color: ETICHETTE_STATO[p.stato].colore, fontWeight: 600 }}>
                    {ETICHETTE_STATO[p.stato].testo}
                  </td>
                  <td>
                    {tab === 'prossime' && p.stato === 'in_attesa' && (
                      <button className="pulsante secondario" onClick={() => annulla(p.id)}>Annulla</button>
                    )}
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
