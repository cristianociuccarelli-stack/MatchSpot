import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

export default function Profilo() {
  const { utente, logout } = useAuth();
  const [prenotazioni, setPrenotazioni] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/prenotazioni/mie').then((d) => setPrenotazioni(d.prenotazioni)).catch(() => {});
  }, []);

  if (!utente) return null;

  const iniziali = `${utente.nome?.[0] || ''}${utente.cognome?.[0] || ''}`.toUpperCase();

  const totale = prenotazioni.length;
  const confermate = prenotazioni.filter((p) => p.stato === 'confermata').length;
  const inAttesa = prenotazioni.filter((p) => p.stato === 'in_attesa').length;

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="contenuto">
      <h1>Profilo</h1>

      <div className="card" style={{ background: 'var(--colore-primario)', color: 'white', display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%', background: 'rgba(255,255,255,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700,
        }}>
          {iniziali}
        </div>
        <div>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{utente.nome} {utente.cognome}</p>
          <p style={{ margin: '2px 0', fontSize: 13, opacity: 0.9 }}>{utente.email}</p>
          {utente.telefono && <p style={{ margin: '2px 0', fontSize: 13, opacity: 0.9 }}>{utente.telefono}</p>}
          <span className="badge" style={{ background: 'rgba(255,255,255,0.25)' }}>{utente.ruolo}</span>
        </div>
      </div>

      {utente.ruolo !== 'admin' && (
        <div className="stat-grid">
          <div className="card">
            <div className="stat-numero">{totale}</div>
            <div className="stat-etichetta">Prenotazioni totali</div>
          </div>
          <div className="card">
            <div className="stat-numero">{confermate}</div>
            <div className="stat-etichetta">Confermate</div>
          </div>
          <div className="card">
            <div className="stat-numero">{inAttesa}</div>
            <div className="stat-etichetta">In attesa</div>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        {utente.ruolo !== 'admin' && (
          <button className="link" style={{ padding: '14px 20px', borderBottom: '1px solid var(--colore-bordo)' }} onClick={() => navigate('/prenotazioni')}>
            <i className="ti ti-calendar-event" /> Le mie prenotazioni
          </button>
        )}
        <button className="link" style={{ padding: '14px 20px', borderBottom: '1px solid var(--colore-bordo)' }} onClick={() => navigate('/notifiche')}>
          <i className="ti ti-bell" /> Notifiche
        </button>
        {(utente.ruolo === 'gestore' || utente.ruolo === 'admin') && (
          <button className="link" style={{ padding: '14px 20px', borderBottom: '1px solid var(--colore-bordo)' }} onClick={() => navigate('/gestore')}>
            <i className="ti ti-building-stadium" /> Dashboard Gestore
          </button>
        )}
        {utente.ruolo === 'admin' && (
          <button className="link" style={{ padding: '14px 20px', borderBottom: '1px solid var(--colore-bordo)' }} onClick={() => navigate('/admin')}>
            <i className="ti ti-shield-lock" /> Dashboard Admin
          </button>
        )}
        <button className="link" style={{ padding: '14px 20px', color: 'var(--colore-errore)' }} onClick={handleLogout}>
          <i className="ti ti-logout" /> Esci
        </button>
      </div>
    </div>
  );
}
