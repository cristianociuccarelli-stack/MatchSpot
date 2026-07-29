// NotificationBell.jsx
// Campanellina delle notifiche mostrata in alto: al click apre un piccolo
// pannello a comparsa con le notifiche più recenti, dove si possono anche
// segnare come lette senza dover cambiare pagina.

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api';

export function NotificationBell() {
  const [notifiche, setNotifiche] = useState([]);
  const [aperto, setAperto] = useState(false);
  const riferimento = useRef(null);
  const navigate = useNavigate();

  async function carica() {
    try {
      const dati = await api.get('/notifiche');
      setNotifiche(dati.notifiche);
    } catch {
      // silenzioso: la campanella non deve bloccare il resto della pagina
    }
  }

  useEffect(() => { carica(); }, []);

  // Chiude il pannello se si clicca fuori
  useEffect(() => {
    function handleClickFuori(e) {
      if (riferimento.current && !riferimento.current.contains(e.target)) setAperto(false);
    }
    document.addEventListener('mousedown', handleClickFuori);
    return () => document.removeEventListener('mousedown', handleClickFuori);
  }, []);

  async function segnaComeLetta(id, e) {
    e.stopPropagation();
    try {
      await api.put(`/notifiche/${id}/letta`, {});
      carica();
    } catch {
      // ignora errori qui, l'utente puo' riprovare dalla pagina Notifiche
    }
  }

  const nonLette = notifiche.filter((n) => !n.letta);
  const recenti = notifiche.slice(0, 5);

  return (
    <div ref={riferimento} style={{ position: 'relative' }}>
      <button
        onClick={() => { setAperto((v) => !v); if (!aperto) carica(); }}
        style={{
          position: 'relative', background: 'var(--colore-bianco)', border: '1px solid var(--colore-bordo)',
          borderRadius: 12, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', fontSize: 18, color: 'var(--colore-testo)',
        }}
        aria-label="Notifiche"
      >
        <i className="ti ti-bell" />
        {nonLette.length > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4, background: 'var(--colore-errore)', color: 'white',
            borderRadius: 999, fontSize: 10, fontWeight: 700, minWidth: 16, height: 16,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px',
          }}>
            {nonLette.length}
          </span>
        )}
      </button>

      {aperto && (
        <div style={{
          position: 'absolute', top: 48, right: 0, width: 320, maxHeight: 360, overflowY: 'auto',
          background: 'var(--colore-bianco)', border: '1px solid var(--colore-bordo)', borderRadius: 14,
          boxShadow: '0 8px 24px rgba(0,0,0,0.12)', zIndex: 100, padding: 8,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px 10px' }}>
            <strong style={{ fontSize: 14 }}>Notifiche</strong>
            <button
              className="link"
              style={{ width: 'auto', fontSize: 12, color: 'var(--colore-primario)' }}
              onClick={() => { setAperto(false); navigate('/notifiche'); }}
            >
              Vedi tutte
            </button>
          </div>

          {recenti.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--colore-testo-secondario)', padding: '0 8px 8px' }}>Nessuna notifica.</p>
          ) : (
            recenti.map((n) => (
              <div
                key={n.id}
                className={`notifica ${!n.letta ? 'non-letta' : ''}`}
                style={{ marginBottom: 6, cursor: 'pointer' }}
                onClick={() => { setAperto(false); navigate('/prenotazioni'); }}
              >
                <i className="ti ti-bell" style={{ color: 'var(--colore-primario)', fontSize: 14 }} />
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 13 }}>{n.messaggio}</p>
                  <span style={{ fontSize: 11, color: 'var(--colore-testo-secondario)' }}>
                    {new Date(n.creato_il).toLocaleString('it-IT')}
                  </span>
                </div>
                {!n.letta && (
                  <button
                    className="pulsante secondario"
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={(e) => segnaComeLetta(n.id, e)}
                  >
                    Letta
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
