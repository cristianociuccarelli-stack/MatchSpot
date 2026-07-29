import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { NotificationBell } from '../NotificationBell';

const SPORT = [
  { valore: '', etichetta: 'Tutti', icona: 'ti ti-apps' },
  { valore: 'calcio', etichetta: 'Calcio', icona: 'ti ti-ball-football' },
  { valore: 'tennis', etichetta: 'Tennis', icona: 'ti ti-ball-tennis' },
  { valore: 'padel', etichetta: 'Padel', icona: 'ti ti-square' },
  { valore: 'basket', etichetta: 'Basket', icona: 'ti ti-ball-basketball' },
];

// Colore "pieno" per sport (per il chip attivo) e versione chiara dello
// stesso colore per lo sfondo della pagina quando quel filtro è selezionato.
// Valori allineati a quelli usati dal backend per i badge dei campi.
const COLORE_SPORT = {
  calcio: '#2D6A4F',
  tennis: '#8B5E3C',
  padel: '#1E3A5F',
  basket: '#E85D04',
};

const SFONDO_CHIARO_SPORT = {
  calcio: '#E8F1EC',
  tennis: '#F1E9E0',
  padel: '#E4EAF3',
  basket: '#FDECDD',
};

export default function Home() {
  const [campi, setCampi] = useState([]);
  const [sportSelezionato, setSportSelezionato] = useState('');
  const [ricerca, setRicerca] = useState('');
  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    async function carica() {
      setCaricamento(true);
      try {
        const query = sportSelezionato ? `?sport=${sportSelezionato}` : '';
        const dati = await api.get(`/campi${query}`);
        setCampi(dati.campi);
      } catch (err) {
        setErrore(err.message);
      } finally {
        setCaricamento(false);
      }
    }
    carica();
  }, [sportSelezionato]);

  // Cambia lo sfondo della pagina in base allo sport selezionato, e lo
  // ripristina al valore di default quando si torna su "Tutti" o si esce
  // da questa pagina.
  useEffect(() => {
    document.body.style.backgroundColor = sportSelezionato ? SFONDO_CHIARO_SPORT[sportSelezionato] : '';
    return () => { document.body.style.backgroundColor = ''; };
  }, [sportSelezionato]);

  const campiFiltrati = campi.filter((c) => c.nome.toLowerCase().includes(ricerca.toLowerCase()));

  return (
    <div className="contenuto">
      <div className="topbar">
        <h1>Campi disponibili</h1>
        <NotificationBell />
      </div>

      <input
        placeholder="Cerca un campo per nome (es. Campo Centrale A)"
        value={ricerca}
        onChange={(e) => setRicerca(e.target.value)}
        style={{ marginBottom: 16 }}
      />

      <div className="filtri-sport">
        {SPORT.map((s) => {
          const attivo = sportSelezionato === s.valore;
          const coloreSport = s.valore ? COLORE_SPORT[s.valore] : 'var(--colore-primario)';
          return (
            <button
              key={s.valore}
              className={`filtro-sport ${attivo ? 'attivo' : ''}`}
              onClick={() => setSportSelezionato(s.valore)}
              style={attivo ? { background: coloreSport, borderColor: coloreSport, color: 'white' } : undefined}
            >
              <i className={s.icona} /> {s.etichetta}
            </button>
          );
        })}
      </div>

      {errore && <div className="errore-form">{errore}</div>}
      {caricamento ? (
        <p>Caricamento...</p>
      ) : campiFiltrati.length === 0 ? (
        <p>Nessun campo trovato.</p>
      ) : (
        <div className="griglia-card">
          {campiFiltrati.map((c) => (
            <Link key={c.id} to={`/campi/${c.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="badge" style={{ background: c.colore }}>{c.sport}</span>
              <h3 style={{ margin: '10px 0 4px' }}>{c.nome}</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--colore-testo-secondario)' }}>
                <i className="ti ti-map-pin" /> {c.indirizzo}
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 13 }}>
                Superficie: {c.tipo_superficie}
              </p>
              <p style={{ margin: '4px 0 0', fontWeight: 600, color: 'var(--colore-primario)' }}>
                {Number(c.prezzo_orario).toFixed(2)} EUR / ora
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
