import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

function oggiISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function CampoDettaglio() {
  const { id } = useParams();
  const { utente } = useAuth();
  const navigate = useNavigate();
  const [campo, setCampo] = useState(null);
  const [data, setData] = useState(oggiISO());
  const [slot, setSlot] = useState([]);
  const [slotSelezionato, setSlotSelezionato] = useState(null);
  const [messaggio, setMessaggio] = useState('');
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);

  useEffect(() => {
    api.get(`/campi/${id}`).then((d) => setCampo(d.campo)).catch((e) => setErrore(e.message));
  }, [id]);

  useEffect(() => {
    caricaSlot();
    setSlotSelezionato(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, data]);

  async function caricaSlot() {
    try {
      const d = await api.get(`/campi/${id}/slot?data=${data}`);
      setSlot(d.slot);
    } catch (err) {
      setErrore(err.message);
    }
  }

  function selezionaSlot(orario) {
    setErrore('');
    setMessaggio('');
    setSlotSelezionato((attuale) => (attuale === orario ? null : orario));
  }

  async function inviaRichiesta() {
    if (!slotSelezionato) return;

    // Chi sfoglia il sito senza account puo' arrivare fin qui: solo al
    // momento di prenotare davvero gli chiediamo di accedere, portandolo
    // poi dritto qui una volta autenticato (grazie allo stato "tornaA").
    if (!utente) {
      navigate('/login', { state: { tornaA: `/campi/${id}` } });
      return;
    }

    setErrore('');
    setMessaggio('');
    setInvio(true);
    try {
      await api.post('/prenotazioni', { campo_id: Number(id), data, ora_inizio: slotSelezionato });
      setMessaggio(`Richiesta inviata per le ${slotSelezionato}. In attesa di conferma dal gestore.`);
      setSlotSelezionato(null);
      caricaSlot();
    } catch (err) {
      setErrore(err.message);
    } finally {
      setInvio(false);
    }
  }

  if (!campo) return <div className="contenuto">Caricamento...</div>;

  return (
    <div className="contenuto">
      <div className="card">
        <span className="badge" style={{ background: campo.colore }}>{campo.sport}</span>
        <h1 style={{ margin: '10px 0 4px' }}>{campo.nome}</h1>
        <p style={{ color: 'var(--colore-testo-secondario)' }}>
          <i className="ti ti-map-pin" /> {campo.indirizzo} &middot; Superficie: {campo.tipo_superficie}
        </p>
        <p style={{ fontWeight: 600, color: 'var(--colore-primario)' }}>
          {Number(campo.prezzo_orario).toFixed(2)} EUR / ora &middot; Gestore: {campo.gestore_nome}
        </p>

        <div style={{ marginTop: 20 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Seleziona una data</label>
          <input type="date" value={data} min={oggiISO()} onChange={(e) => setData(e.target.value)} style={{ maxWidth: 200 }} />
        </div>

        {!utente && (
          <div style={{ marginTop: 12, fontSize: 13, color: 'var(--colore-testo-secondario)' }}>
            <i className="ti ti-info-circle" /> Puoi sfogliare gli orari liberamente. Per prenotare ti chiederemo di accedere.
          </div>
        )}

        {errore && <div className="errore-form" style={{ marginTop: 12 }}>{errore}</div>}
        {messaggio && <div style={{ color: 'var(--colore-successo)', marginTop: 12, fontSize: 14 }}>{messaggio}</div>}

        <div className="griglia-slot">
          {slot.map((s) => (
            <button
              key={s.orario}
              className={`slot ${s.stato} ${slotSelezionato === s.orario ? 'selezionato' : ''}`}
              disabled={s.stato !== 'libero'}
              onClick={() => selezionaSlot(s.orario)}
              title={s.stato === 'in_attesa' ? 'In attesa di conferma' : s.stato === 'confermata' ? 'Gia prenotato' : 'Disponibile'}
            >
              {s.orario}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 16, marginTop: 16, fontSize: 12, color: 'var(--colore-testo-secondario)' }}>
          <span><span className="slot libero" style={{ display: 'inline-block', width: 14, height: 14, padding: 0 }} /> Libero</span>
          <span><span className="slot in_attesa" style={{ display: 'inline-block', width: 14, height: 14, padding: 0 }} /> In attesa</span>
          <span><span className="slot confermata" style={{ display: 'inline-block', width: 14, height: 14, padding: 0 }} /> Confermato</span>
        </div>

        {slotSelezionato && (
          <div className="card" style={{ marginTop: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--colore-bianco-alto)' }}>
            <div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--colore-testo-secondario)' }}>Slot selezionato</p>
              <p style={{ margin: 0, fontWeight: 700 }}>{data} &middot; {slotSelezionato}</p>
            </div>
            <button className="pulsante" onClick={inviaRichiesta} disabled={invio}>
              {invio ? 'Invio in corso...' : utente ? 'Invia richiesta' : 'Accedi per prenotare'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
