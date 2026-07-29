import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

export default function Registrati() {
  const [form, setForm] = useState({ nome: '', cognome: '', telefono: '', email: '', password: '' });
  const [errore, setErrore] = useState('');
  const [caricamento, setCaricamento] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  function aggiorna(campo, valore) {
    setForm((f) => ({ ...f, [campo]: valore }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrore('');
    setCaricamento(true);
    try {
      const dati = await api.post('/auth/register', form);
      login(dati.token, dati.utente);
      navigate('/');
    } catch (err) {
      setErrore(err.message);
    } finally {
      setCaricamento(false);
    }
  }

  return (
    <div className="form-auth">
      <div className="card" style={{ width: 380 }}>
        <div className="icona-app"><i className="ti ti-ball-basketball" /></div>
        <h1 style={{ color: 'var(--colore-testo)', fontSize: 26, fontWeight: 600, margin: '0 0 6px' }}>Crea account</h1>
        <p style={{ color: 'var(--colore-testo-secondario)', fontSize: 14, margin: '0 0 28px' }}>Inizia a prenotare i tuoi campi</p>
        <form className="form" onSubmit={handleSubmit}>
          <div style={{ display: 'flex', gap: 10 }}>
            <input placeholder="Nome" value={form.nome} onChange={(e) => aggiorna('nome', e.target.value)} required />
            <input placeholder="Cognome" value={form.cognome} onChange={(e) => aggiorna('cognome', e.target.value)} required />
          </div>
          <input type="email" placeholder="Email" value={form.email} onChange={(e) => aggiorna('email', e.target.value)} required />
          <input type="tel" placeholder="Telefono" value={form.telefono} onChange={(e) => aggiorna('telefono', e.target.value)} />
          <input type="password" placeholder="Password (min 6 caratteri)" value={form.password} onChange={(e) => aggiorna('password', e.target.value)} required />
          {errore && <div className="errore-form">{errore}</div>}
          <button className="pulsante" type="submit" disabled={caricamento}>
            {caricamento ? 'Registrazione in corso...' : 'Crea account'}
          </button>
        </form>
        <p style={{ fontSize: 13, marginTop: 20, color: 'var(--colore-testo-secondario)' }}>
          Hai gia un account? <Link to="/login" style={{ color: 'var(--colore-primario)', fontWeight: 600, textDecoration: 'none' }}>Accedi</Link>
        </p>
      </div>
    </div>
  );
}
