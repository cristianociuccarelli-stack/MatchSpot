import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

// Pagina di cambio password, usata sia volontariamente sia in modo
// obbligato quando l'utente (tipicamente l'admin di default) ha ancora
// il flag must_change_password a TRUE.
// Usa lo stesso layout centrato ("form-auth") di Login/Registrati, invece
// di essere dentro il contenuto normale della pagina: essendo spesso il
// primissimo passo dopo il login, deve avere lo stesso peso visivo.
export default function CambiaPassword() {
  const { utente, setUtente } = useAuth();
  const obbligatorio = utente?.must_change_password;
  const [vecchiaPassword, setVecchiaPassword] = useState('');
  const [nuovaPassword, setNuovaPassword] = useState('');
  const [conferma, setConferma] = useState('');
  const [errore, setErrore] = useState('');
  const [messaggio, setMessaggio] = useState('');
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setErrore('');
    setMessaggio('');

    if (nuovaPassword !== conferma) {
      setErrore('Le due password non coincidono');
      return;
    }

    try {
      await api.put('/auth/cambia-password', { vecchiaPassword, nuovaPassword });
      setUtente((u) => ({ ...u, must_change_password: false }));
      setMessaggio('Password aggiornata con successo');
      setTimeout(() => navigate('/'), 800);
    } catch (err) {
      setErrore(err.message);
    }
  }

  return (
    <div className="form-auth">
      <div className="card" style={{ width: 380 }}>
        <div className="icona-app"><i className="ti ti-lock" /></div>
        <h1 style={{ color: 'var(--colore-testo)', fontSize: 26, fontWeight: 600, margin: '0 0 6px' }}>
          {obbligatorio ? 'Cambio password obbligatorio' : 'Cambia password'}
        </h1>
        <p style={{ color: 'var(--colore-testo-secondario)', fontSize: 14, margin: '0 0 28px' }}>
          {obbligatorio
            ? 'Per motivi di sicurezza devi impostare una nuova password prima di poter continuare a usare MatchSpot.'
            : 'Scegli una nuova password sicura.'}
        </p>

        <form className="form" onSubmit={handleSubmit}>
          {!obbligatorio && (
            <input type="password" placeholder="Password attuale" value={vecchiaPassword} onChange={(e) => setVecchiaPassword(e.target.value)} required />
          )}
          <input type="password" placeholder="Nuova password" value={nuovaPassword} onChange={(e) => setNuovaPassword(e.target.value)} required />
          <input type="password" placeholder="Conferma nuova password" value={conferma} onChange={(e) => setConferma(e.target.value)} required />
          {errore && <div className="errore-form">{errore}</div>}
          {messaggio && <div style={{ color: 'var(--colore-successo)', fontSize: 13 }}>{messaggio}</div>}
          <button className="pulsante" type="submit">Salva nuova password</button>
        </form>
      </div>
    </div>
  );
}
