// Sidebar.jsx
// Navigazione principale: sidebar fissa su desktop, tab bar in basso su mobile.
// Le voci mostrate cambiano in base al ruolo dell'utente autenticato.
// Per l'admin la prima voce porta alla Home Admin (statistiche globali)
// invece che alla griglia dei campi, coerentemente col mockup di riferimento.

import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

function vociMenu(ruolo) {
  const base = [
    ruolo === 'admin'
      ? { percorso: '/admin', etichetta: 'Home', icona: 'ti ti-home', end: true }
      : { percorso: '/', etichetta: 'Campi', icona: 'ti ti-home', end: true },
  ];
  if (ruolo !== 'admin') {
    base.push({ percorso: '/prenotazioni', etichetta: 'Prenotazioni', icona: 'ti ti-calendar-event', end: true });
  }
  base.push({ percorso: '/notifiche', etichetta: 'Notifiche', icona: 'ti ti-bell', end: true });
  if (ruolo === 'gestore' || ruolo === 'admin') {
    base.push({ percorso: '/gestore', etichetta: 'Gestore', icona: 'ti ti-building-stadium', end: true });
  }
  if (ruolo === 'admin') {
    base.push({ percorso: '/admin/gestione', etichetta: 'Gestione', icona: 'ti ti-shield-lock', end: true });
  }
  return base;
}

export function Sidebar() {
  const { utente, logout } = useAuth();
  const navigate = useNavigate();
  const voci = vociMenu(utente?.ruolo);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <nav className="sidebar">
      <div className="logo">
        <i className="ti ti-ball-basketball" /> MatchSpot
      </div>
      {voci.map((v) => (
        <NavLink key={v.percorso} to={v.percorso} className={({ isActive }) => (isActive ? 'attivo' : '')} end={v.end}>
          <i className={v.icona} /> {v.etichetta}
        </NavLink>
      ))}
      <div className="spacer" />
      <button className="link" onClick={() => navigate('/profilo')}>
        <i className="ti ti-user-circle" /> {utente?.nome} {utente?.cognome}
      </button>
      <button className="link" onClick={handleLogout}>
        <i className="ti ti-logout" /> Esci
      </button>
    </nav>
  );
}

export function TabBar() {
  const { utente } = useAuth();
  const voci = vociMenu(utente?.ruolo);

  return (
    <div className="tabbar">
      {voci.map((v) => (
        <NavLink key={v.percorso} to={v.percorso} className={({ isActive }) => (isActive ? 'attivo' : '')} end={v.end}>
          <i className={v.icona} />
          {v.etichetta}
        </NavLink>
      ))}
      <NavLink to="/profilo" className={({ isActive }) => (isActive ? 'attivo' : '')} end>
        <i className="ti ti-user-circle" />
        Profilo
      </NavLink>
    </div>
  );
}
