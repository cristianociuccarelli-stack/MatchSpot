// App.jsx
// Definisce il routing dell'applicazione e la protezione delle rotte
// in base allo stato di autenticazione e al ruolo dell'utente.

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

// Layout con sidebar (desktop) + tab bar (mobile), usato per tutte le
// pagine protette da autenticazione.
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

      <Route path="/cambia-password" element={utente ? <div className="app-layout"><CambiaPassword /></div> : <Navigate to="/login" replace />} />

      <Route path="/" element={<LayoutProtetto><RadiceSmart /></LayoutProtetto>} />
      <Route path="/campi/:id" element={<LayoutProtetto><CampoDettaglio /></LayoutProtetto>} />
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
