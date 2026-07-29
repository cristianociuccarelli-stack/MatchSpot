import { useEffect, useState } from 'react';
import { api } from '../api';

// Classifica il "tipo" di notifica in base al testo del messaggio generato
// dal backend (confermata / rifiutata / in attesa), per colorare l'icona
// e calcolare le statistiche in alto, senza dover aggiungere una colonna
// dedicata al database.
function classificaNotifica(messaggio) {
  if (messaggio.includes('confermata')) return { tipo: 'confermata', colore: 'var(--colore-successo)', icona: 'ti ti-check' };
  if (messaggio.includes('rifiutata')) return { tipo: 'rifiutata', colore: 'var(--colore-errore)', icona: 'ti ti-x' };
  return { tipo: 'in_attesa', colore: 'var(--colore-attesa)', icona: 'ti ti-clock' };
}

export default function Notifiche() {
  const [notifiche, setNotifiche] = useState([]);
  const [errore, setErrore] = useState('');
  const [tab, setTab] = useState('non_lette'); // 'non_lette' | 'precedenti'

  async function carica() {
    try {
      const dati = await api.get('/notifiche');
      setNotifiche(dati.notifiche);
    } catch (err) {
      setErrore(err.message);
    }
  }

  useEffect(() => { carica(); }, []);

  async function segnaComeLetta(id) {
    try {
      await api.put(`/notifiche/${id}/letta`, {});
      carica();
    } catch (err) {
      setErrore(err.message);
    }
  }

  const nonLette = notifiche.filter((n) => !n.letta);
  const precedenti = notifiche.filter((n) => n.letta);
  const confermate = notifiche.filter((n) => classificaNotifica(n.messaggio).tipo === 'confermata');
  const elencoVisibile = tab === 'non_lette' ? nonLette : precedenti;

  return (
    <div className="contenuto">
      <h1>Notifiche</h1>

      <div className="stat-grid">
        <div className="card">
          <div className="stat-numero">{notifiche.length}</div>
          <div className="stat-etichetta">Totale</div>
        </div>
        <div className="card">
          <div className="stat-numero">{nonLette.length}</div>
          <div className="stat-etichetta">Non lette</div>
        </div>
        <div className="card">
          <div className="stat-numero">{confermate.length}</div>
          <div className="stat-etichetta">Confermate</div>
        </div>
      </div>

      <div className="filtri-sport">
        <button className={`filtro-sport ${tab === 'non_lette' ? 'attivo' : ''}`} onClick={() => setTab('non_lette')}>
          Non lette ({nonLette.length})
        </button>
        <button className={`filtro-sport ${tab === 'precedenti' ? 'attivo' : ''}`} onClick={() => setTab('precedenti')}>
          Precedenti ({precedenti.length})
        </button>
      </div>

      {errore && <div className="errore-form">{errore}</div>}
      {elencoVisibile.length === 0 ? (
        <p>{tab === 'non_lette' ? 'Nessuna notifica non letta.' : 'Nessuna notifica precedente.'}</p>
      ) : (
        elencoVisibile.map((n) => {
          const info = classificaNotifica(n.messaggio);
          return (
            <div key={n.id} className={`notifica ${!n.letta ? 'non-letta' : ''}`}>
              <i className={info.icona} style={{ color: info.colore }} />
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0 }}>{n.messaggio}</p>
                <span style={{ fontSize: 12, color: 'var(--colore-testo-secondario)' }}>
                  {new Date(n.creato_il).toLocaleString('it-IT')}
                </span>
              </div>
              {!n.letta && (
                <button className="pulsante secondario" onClick={() => segnaComeLetta(n.id)}>Segna come letta</button>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
