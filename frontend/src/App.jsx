// App.jsx
// Routing dell'applicazione.
//
// Filosofia di accesso: la Home (elenco campi) e il dettaglio di un campo
// sono PUBBLICI, consultabili anche senza account, come su una vera
// piattaforma di prenotazione (si guarda prima, ci si registra solo quando
// si vuole davvero prenotare). Le altre sezioni (prenotazioni personali,
// notifiche, profilo, dashboard gestore/admin) restano protette da login.

import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Sidebar, TabBar } from './Sidebar';

import Login from './pages/Login';
import Registrati from './pages/Registrati';
import CambiaPassword from './pages/CambiaPassword';
import Home from './pages/Home';
import CampoDettaglio from './pages/CampoDettaglio';
import MiePrenotazioni from './pages/MiePrenotazioni';
import Notifiche from './pages/Notifiche';
import Profilo from './pages/Profilo';
import GestoreDashboard from './pages/GestoreDashboard';
import AdminHome from './pages/AdminHome';
import AdminDashboard from './pages/AdminDashboard';

// Layout pubblico: mostra sempre sidebar/tab bar + contenuto, senza
// richiedere il login. Usato per le pagine consultabili da chiunque.
function LayoutPubblico({ children }) {
  return (
    <div className="app-layout">
      <Sidebar />
      {children}
      <TabBar />
    </div>
  );
}

// Layout protetto: richiede un utente autenticato, altrimenti reindirizza
// al login (ricordando la pagina di destinazione). Gestisce anche il
// redirect forzato al cambio password quando must_change_password e' true.
function LayoutProtetto({ children }) {
  const { utente, caricamento } = useAuth();
  if (caricamento) return <div className="contenuto">Caricamento...</div>;
  if (!utente) return <Navigate to="/login" replace />;
  if (utente.must_change_password) return <Navigate to="/cambia-password" replace />;
  return (
    <div className="app-layout">
      <Sidebar />
      {children}
      <TabBar />
    </div>
  );
}

// Per l'admin la home dei campi non ha senso (non prenota lui): viene
// reindirizzato automaticamente alla Home Admin con le statistiche globali.
function RadiceSmart() {
  const { utente } = useAuth();
  if (utente?.ruolo === 'admin') return <Navigate to="/admin" replace />;
  return <Home />;
}

// Protegge le rotte riservate a specifici ruoli (es. gestore, admin)
function RottaRuolo({ ruoliAmmessi, children }) {
  const { utente } = useAuth();
  if (!ruoliAmmessi.includes(utente?.ruolo)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { utente, caricamento } = useAuth();

  if (caricamento) return <div className="contenuto">Caricamento...</div>;

  return (
    <Routes>
      <Route path="/login" element={utente ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/registrati" element={utente ? <Navigate to="/" replace /> : <Registrati />} />

      {/* Cambio password: pagina a se stante, niente sidebar (come login/registrati) */}
      <Route path="/cambia-password" element={utente ? <CambiaPassword /> : <Navigate to="/login" replace />} />

      {/* Pubbliche: consultabili senza account */}
      <Route path="/" element={<LayoutPubblico><RadiceSmart /></LayoutPubblico>} />
      <Route path="/campi/:id" element={<LayoutPubblico><CampoDettaglio /></LayoutPubblico>} />

      {/* Protette: richiedono login */}
      <Route
        path="/prenotazioni"
        element={
          <LayoutProtetto>
            <RottaRuolo ruoliAmmessi={['utente', 'gestore']}><MiePrenotazioni /></RottaRuolo>
          </LayoutProtetto>
        }
      />
      <Route path="/notifiche" element={<LayoutProtetto><Notifiche /></LayoutProtetto>} />
      <Route path="/profilo" element={<LayoutProtetto><Profilo /></LayoutProtetto>} />

      <Route
        path="/gestore"
        element={
          <LayoutProtetto>
            <RottaRuolo ruoliAmmessi={['gestore', 'admin']}><GestoreDashboard /></RottaRuolo>
          </LayoutProtetto>
        }
      />
      <Route
        path="/admin"
        element={
          <LayoutProtetto>
            <RottaRuolo ruoliAmmessi={['admin']}><AdminHome /></RottaRuolo>
          </LayoutProtetto>
        }
      />
      <Route
        path="/admin/gestione"
        element={
          <LayoutProtetto>
            <RottaRuolo ruoliAmmessi={['admin']}><AdminDashboard /></RottaRuolo>
          </LayoutProtetto>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
