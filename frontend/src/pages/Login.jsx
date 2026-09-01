import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errore, setErrore] = useState('');
  const [caricamento, setCaricamento] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(e) {
    e.preventDefault();
    setErrore('');
    setCaricamento(true);
    try {
      const dati = await api.post('/auth/login', { email, password });
      login(dati.token, dati.utente);
      if (dati.utente.must_change_password) {
        navigate('/cambia-password');
      } else {
        navigate(location.state?.tornaA || '/');
      }
    } catch (err) {
      setErrore(err.message);
    } finally {
      setCaricamento(false);
    }
  }

  return (
    <div className="form-auth">
      <div className="card" style={{ width: 360 }}>
        <div className="icona-app"><i className="ti ti-ball-basketball" /></div>
        <h1 style={{ color: 'var(--colore-testo)', fontSize: 26, fontWeight: 600, margin: '0 0 6px' }}>Bentornato</h1>
        <p style={{ color: 'var(--colore-testo-secondario)', fontSize: 14, margin: '0 0 28px' }}>Accedi per prenotare il tuo campo</p>
        <form className="form" onSubmit={handleSubmit}>
          <input type="text" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {errore && <div className="errore-form">{errore}</div>}
          <button className="pulsante" type="submit" disabled={caricamento}>
            {caricamento ? 'Accesso in corso...' : 'Accedi'}
          </button>
        </form>
        <p style={{ fontSize: 13, marginTop: 20, color: 'var(--colore-testo-secondario)' }}>
          Non hai un account? <Link to="/registrati" style={{ color: 'var(--colore-primario)', fontWeight: 600, textDecoration: 'none' }}>Registrati</Link>
        </p>
      </div>
    </div>
  );
}
