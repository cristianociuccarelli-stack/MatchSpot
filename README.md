# MatchSpot

Applicazione web full-stack **cloud-native** per la prenotazione di campi sportivi (calcio, tennis, padel, basket). Gli utenti sfogliano i campi disponibili, scelgono uno slot orario da una griglia di disponibilita' in tempo reale e prenotano; i gestori confermano o rifiutano le richieste; un amministratore supervisiona l'intero sistema.

> Progetto universitario — sviluppato come esercizio di architettura cloud-native a 3 livelli (frontend / backend / database separati), containerizzata con Docker e distribuita su Render.com.

---

## Indice

1. [Architettura](#architettura)
2. [Diagramma Entita-Relazione](#diagramma-entita-relazione-er)
3. [Stack tecnologico](#stack-tecnologico)
4. [Ruoli utente](#ruoli-utente)
5. [Avvio in locale con Docker](#avvio-in-locale-con-docker-compose)
6. [Documentazione API](#documentazione-api)
7. [Credenziali di prova](#credenziali-di-prova)
8. [Deployment su Render](#deployment-su-render)
9. [CI/CD](#cicd-github--render)
10. [Struttura del progetto](#struttura-del-progetto)

---

## Architettura

L'applicazione e' composta da **tre servizi indipendenti**, ognuno con il proprio ciclo di vita, la propria immagine Docker e il proprio health check. Questo la rende "cloud-native": ogni componente puo' essere scalato, riavviato o sostituito senza toccare gli altri.

```
┌────────────────────┐        HTTP REST/JSON        ┌──────────────────────┐        SQL / TCP        ┌────────────────────────┐
│  Frontend (React)  │ ────────────────────────────▶ │  Backend (Node.js)   │ ───────────────────────▶ │  Database (PostgreSQL) │
│  Render Static Site│                                │  Render Web Service  │                          │  Render Managed DB     │
│  nginx + build Vite│ ◀──────────────────────────── │  Express + pg + JWT  │ ◀─────────────────────── │  (persistente, backup) │
└────────────────────┘                                └──────────────────────┘                          └────────────────────────┘
```

Punti chiave rispetto a una versione "non cloud-native" con SQLite embedded:

- **Database come servizio separato**: PostgreSQL gira nel proprio container/servizio, non e' un file dentro il container del backend. I dati sopravvivono al riavvio o alla sostituzione del backend.
- **Persistenza reale**: in locale tramite volume Docker nominato (`dbdata`), in produzione tramite il Managed PostgreSQL di Render (storage persistente e backup automatici anche sul piano free).
- **Health check su ogni container**: `docker-compose.yml` definisce un `healthcheck` per `db`, `backend` e `frontend`; Render usa `healthCheckPath: /api/health` per il backend prima di instradargli traffico.
- **Configurazione tramite variabili d'ambiente** (dotenv in locale, environment variables su Render): nessun segreto o connection string e' scritto nel codice.
- **Stateless backend**: l'autenticazione usa JWT invece di sessioni in memoria, quindi il backend puo' essere riavviato o scalato orizzontalmente senza perdere le sessioni utente.

---

## Diagramma Entita-Relazione (ER)

```mermaid
erDiagram
    UTENTI ||--o{ CAMPI : "gestisce (gestore_id)"
    UTENTI ||--o{ PRENOTAZIONI : "effettua (utente_id)"
    UTENTI ||--o{ NOTIFICHE : "riceve (utente_id)"
    CAMPI  ||--o{ PRENOTAZIONI : "e oggetto di (campo_id)"

    UTENTI {
        int id PK
        string nome
        string email UK
        string password_hash
        string ruolo "utente | gestore | admin"
        bool must_change_password
        timestamp creato_il
    }

    CAMPI {
        int id PK
        string nome
        string sport "calcio | tennis | padel | basket"
        string tipo_superficie
        string indirizzo
        numeric prezzo_orario
        int gestore_id FK
        timestamp creato_il
    }

    PRENOTAZIONI {
        int id PK
        int campo_id FK
        int utente_id FK
        date data
        time ora_inizio
        time ora_fine
        string stato "in_attesa | confermata | rifiutata | annullata"
        timestamp creato_il
    }

    NOTIFICHE {
        int id PK
        int utente_id FK
        text messaggio
        bool letta
        timestamp creato_il
    }
```

Lo schema SQL completo, con vincoli ed indici, si trova in [`backend/schema.sql`](backend/schema.sql). Il vincolo `UNIQUE (campo_id, data, ora_inizio)` sulla tabella `prenotazioni` impedisce a livello di database la doppia prenotazione dello stesso slot.

---

## Stack tecnologico

| Livello     | Tecnologia                                              |
|-------------|----------------------------------------------------------|
| Frontend    | React 18 + Vite, React Router DOM, Tabler Icons (CDN)     |
| Backend     | Node.js 20 + Express, `pg` (driver PostgreSQL), `bcrypt`, `jsonwebtoken`, `dotenv` |

> **JWT (JSON Web Token)**: e' lo standard per fare autenticazione stateless nelle REST API. Il token, firmato dal backend al login, contiene le informazioni sull'utente (id, ruolo, nome) e viene verificato ad ogni richiesta senza bisogno di consultare il database o mantenere sessioni in memoria — per questo il backend rimane senza stato e puo' essere riavviato o scalato liberamente.
| Database    | PostgreSQL 16, servizio indipendente                      |
| Container   | Docker, docker-compose (3 servizi: db, backend, frontend) |
| Deployment  | Render.com (Static Site + Web Service + Managed PostgreSQL) |

---

## Ruoli utente

| Ruolo    | Permessi |
|----------|----------|
| **Utente**  | Registrazione libera, ricerca campi, prenotazione slot, gestione notifiche, cronologia prenotazioni |
| **Gestore** | Tutto quanto sopra + creazione/modifica dei propri campi, conferma/rifiuto delle richieste di prenotazione ricevute |
| **Admin**   | Tutto quanto sopra + statistiche globali, gestione ruoli di ogni utente. Un admin di default viene creato automaticamente al primo avvio del backend, con **cambio password obbligatorio** al primo accesso |

---

## Avvio in locale con Docker Compose

Requisiti: Docker e Docker Compose installati.

```bash
# 1. Clonare il repository
git clone <url-del-repository>
cd matchspot

# 2. Avviare i 3 servizi (build automatica delle immagini al primo avvio)
docker compose up --build

# 3. Attendere che tutti i servizi risultino "healthy"
docker compose ps
```

Servizi raggiungibili:

- Frontend: http://localhost:5173
- Backend (API): http://localhost:4000/api
- Health check backend: http://localhost:4000/api/health
- PostgreSQL: localhost:5432 (utente/password/db: `matchspot`)

Al primo avvio il backend crea automaticamente lo schema del database (`schema.sql`) e l'utente amministratore di default (vedi [Credenziali di prova](#credenziali-di-prova)). I log del container `backend` mostrano le credenziali generate:

```bash
docker compose logs backend | grep -A3 "Admin di default"
```

Per fermare i servizi mantenendo i dati:
```bash
docker compose down
```

Per fermare i servizi e cancellare anche il volume del database:
```bash
docker compose down -v
```

---

## Documentazione API

Tutte le rotte sono sotto il prefisso `/api`. Le rotte protette richiedono l'header `Authorization: Bearer <token>` ottenuto da login/registrazione.

### Autenticazione (`/api/auth`)

| Metodo | Rotta | Descrizione | Autenticazione |
|--------|-------|-------------|-----------------|
| POST | `/auth/register` | Registra un nuovo utente (nome, cognome, telefono, email, password; ruolo `utente`) | No |
| POST | `/auth/login` | Login, restituisce token JWT | No |
| PUT  | `/auth/cambia-password` | Cambia la password (obbligatorio se `must_change_password=true`) | Si |
| GET  | `/auth/me` | Dati dell'utente autenticato | Si |

### Campi (`/api/campi`)

| Metodo | Rotta | Descrizione | Autenticazione |
|--------|-------|-------------|-----------------|
| GET  | `/campi?sport=tennis` | Elenco campi, filtrabile per sport | No |
| GET  | `/campi/:id` | Dettaglio campo | No |
| GET  | `/campi/:id/slot?data=YYYY-MM-DD` | Griglia disponibilita oraria per una data | No |
| POST | `/campi` | Crea un nuovo campo | Si (gestore/admin) |
| PUT  | `/campi/:id` | Modifica un campo | Si (gestore proprietario/admin) |
| GET  | `/campi/gestore/miei` | Campi del gestore autenticato | Si (gestore/admin) |

### Prenotazioni (`/api/prenotazioni`)

| Metodo | Rotta | Descrizione | Autenticazione |
|--------|-------|-------------|-----------------|
| POST | `/prenotazioni` | Richiede uno slot (stato iniziale `in_attesa`) | Si |
| GET  | `/prenotazioni/mie` | Prenotazioni dell'utente autenticato | Si |
| GET  | `/prenotazioni/gestore` | Prenotazioni ricevute sui campi del gestore | Si (gestore/admin) |
| PUT  | `/prenotazioni/:id/stato` | Conferma o rifiuta una prenotazione | Si (gestore proprietario/admin) |
| PUT  | `/prenotazioni/:id/annulla` | L'utente annulla una propria prenotazione | Si |

### Notifiche (`/api/notifiche`)

| Metodo | Rotta | Descrizione | Autenticazione |
|--------|-------|-------------|-----------------|
| GET | `/notifiche` | Elenco notifiche dell'utente | Si |
| PUT | `/notifiche/:id/letta` | Segna una notifica come letta | Si |

### Admin (`/api/admin`)

| Metodo | Rotta | Descrizione | Autenticazione |
|--------|-------|-------------|-----------------|
| GET | `/admin/stats` | Statistiche globali (utenti, campi, prenotazioni, prenotazioni di oggi) | Si (admin) |
| GET | `/admin/prenotazioni` | Tutte le prenotazioni del sistema, con dettagli utente/campo | Si (admin) |
| GET | `/admin/utenti` | Elenco completo utenti | Si (admin) |
| PUT | `/admin/utenti/:id/ruolo` | Cambia il ruolo di un utente | Si (admin) |

### Health check

| Metodo | Rotta | Descrizione |
|--------|-------|-------------|
| GET | `/health` | Verifica che il backend e la connessione al DB siano attivi (usato da Docker/Render) |

---

## Credenziali di prova

**Admin di default** (creato automaticamente al primo avvio, cambio password obbligatorio al primo login):

```
Email:    admin
Password: Admin123!
```

Per testare gli altri ruoli:

1. Registrare un nuovo account da `/registrati` (viene creato come **utente**).
2. Accedere come admin e promuovere quell'utente a **gestore** dalla Dashboard Admin (`/admin`).
3. Accedere come gestore per creare campi e gestire le prenotazioni ricevute.

Le credenziali di default sono configurabili tramite le variabili d'ambiente `DEFAULT_ADMIN_EMAIL` e `DEFAULT_ADMIN_PASSWORD` (vedi `backend/.env.example`), sia in locale che su Render.

---

## Deployment su Render

Il file [`render.yaml`](render.yaml) e' un **Blueprint** che descrive l'intera infrastruttura:

1. `matchspot-db` — database PostgreSQL gestito da Render (piano free, persistente)
2. `matchspot-backend` — Web Service Node.js, riceve `DATABASE_URL` automaticamente dal database tramite `fromDatabase`
3. `matchspot-frontend` — Static Site, build React pubblicata come file statici, con rewrite verso `index.html` per supportare le rotte di React Router

Passi per il deploy:

1. Fare push del repository su GitHub.
2. Su Render: **New > Blueprint**, selezionare il repository.
3. Render legge `render.yaml` e crea automaticamente i 3 servizi.
4. Al termine del primo deploy, aggiornare `CORS_ORIGIN` (backend) e `VITE_API_URL` (frontend) con gli URL pubblici effettivamente assegnati da Render, se diversi da quelli di default indicati nel file.

**Link del deployment**: `<INSERIRE QUI L'URL PUBBLICO DEL FRONTEND SU RENDER DOPO IL DEPLOY>`

---

## CI/CD (GitHub → Render)

Render offre CI/CD nativo basato su GitHub, senza bisogno di scrivere pipeline manuali:

1. Il Blueprint (`render.yaml`) viene collegato al branch `main` del repository GitHub durante la creazione dei servizi.
2. Ad ogni `git push` su `main`, Render riceve un webhook da GitHub e avvia automaticamente:
   - `npm install` (build command del backend)
   - `npm install && npm run build` (build command del frontend)
3. Se la build ha successo e l'health check (`/api/health` per il backend) risponde correttamente, Render sostituisce la versione precedente con zero downtime (rolling deploy).
4. Se la build fallisce o l'health check non risponde entro `start_period`, il deploy precedente resta attivo: questo evita di mettere online una versione rotta.

Per abilitare il deploy automatico su un repository esistente: dashboard di Render → servizio → **Settings > Build & Deploy > Auto-Deploy: Yes**, collegato al branch desiderato.

---

## Struttura del progetto

```
matchspot/
├── backend/
│   ├── index.js               # entry point: avvio server, init DB, admin di default
│   ├── db.js                  # pool di connessione PostgreSQL
│   ├── schema.sql             # definizione tabelle, vincoli, indici
│   ├── middleware/auth.js     # verifica JWT e controllo ruoli
│   ├── routes/
│   │   ├── auth.js
│   │   ├── campi.js
│   │   ├── prenotazioni.js
│   │   ├── notifiche.js
│   │   └── admin.js
│   ├── Dockerfile
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx             # routing e protezione rotte
│   │   ├── AuthContext.jsx     # stato di autenticazione condiviso
│   │   ├── Sidebar.jsx         # sidebar desktop + tab bar mobile
│   │   ├── api.js              # client HTTP verso il backend
│   │   ├── style.css           # tema visivo (panna + verde)
│   │   └── pages/
│   │       ├── Login.jsx
│   │       ├── Registrati.jsx
│   │       ├── CambiaPassword.jsx
│   │       ├── Home.jsx
│   │       ├── CampoDettaglio.jsx
│   │       ├── MiePrenotazioni.jsx
│   │       ├── Notifiche.jsx
│   │       ├── GestoreDashboard.jsx
│   │       └── AdminDashboard.jsx
│   ├── Dockerfile.frontend      # build multi-stage: Vite + nginx
│   ├── nginx.conf
│   ├── .env.example
│   └── package.json
├── docker-compose.yml           # 3 servizi: db, backend, frontend
├── render.yaml                  # blueprint di deployment su Render
├── SPIEGAZIONE-PROGETTO.md      # spiegazione passo-passo delle scelte progettuali
└── README.md
```
