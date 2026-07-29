# Spiegazione del progetto MatchSpot

Questo documento racconta **passo per passo cosa ho costruito e perche'**, in modo da poterlo studiare e spiegare a voce con le mie parole in sede di discussione. Non e' pensato per essere consegnato cosi' com'e' insieme al codice: e' il mio "canovaccio" personale di studio.

---

## 1. Perche' partire da un'idea di "prenotazione campi sportivi"

L'obiettivo del progetto era costruire un'applicazione full-stack con architettura **cloud-native**, cioe' con i tre livelli (interfaccia, logica applicativa, dati) separati in servizi indipendenti che comunicano tramite rete, invece che un'unica applicazione monolitica con tutto dentro un solo processo.

Ho scelto un dominio applicativo semplice da spiegare (prenotare uno slot su un campo sportivo) perche' mi permette di mostrare in modo naturale concetti importanti senza dover inventare complessita' inutile:

- **relazioni tra entita'** (un utente puo' fare piu' prenotazioni, un campo appartiene a un gestore, ecc.)
- **concorrenza sui dati** (due persone che provano a prenotare lo stesso slot nello stesso istante)
- **ruoli e permessi differenziati** (utente, gestore, admin)
- **notifiche asincrone** legate a un cambio di stato

---

## 2. Perche' PostgreSQL come servizio separato e non SQLite

Questa e' la decisione architetturale piu' importante del progetto, quella che rende l'app davvero "cloud-native".

**Il problema con SQLite embedded:** SQLite salva il database in un singolo file sul disco dello stesso container/processo dell'applicazione. Questo crea due problemi seri in un contesto cloud:

1. **Nessuna persistenza reale su piattaforme come Render (piano free).** I container su questi servizi hanno un filesystem *effimero*: ogni volta che il servizio viene riavviato, riavviato per un deploy, o "spinto giu'" per inattivita' (il comportamento tipico dei piani gratuiti), il filesystem viene ricreato da zero e il file SQLite (con tutti i dati) sparisce.
2. **Non scala orizzontalmente.** Se un domani volessi avere piu' istanze del backend dietro un load balancer, ognuna avrebbe il proprio file SQLite scollegato dalle altre: i dati non sarebbero condivisi.

**La soluzione cloud-native:** separare il database in un **servizio a se stante**. In locale questo si traduce in un container Docker dedicato (`db` in `docker-compose.yml`) con un **volume Docker nominato** (`dbdata`) che sopravvive ai riavvii dei container. In produzione, si traduce nell'usare il **PostgreSQL gestito da Render**, che e' un servizio a parte con storage persistente indipendente dal ciclo di vita del backend.

Ho scelto **PostgreSQL** (invece di MySQL o altri) perche':
- e' il database relazionale gestito che quasi tutti i cloud provider offrono come servizio "managed" gratuito o a basso costo (Render, Railway, Supabase, Neon, ecc.), quindi e' una scelta realistica per un progetto che deve essere deployato online;
- supporta bene i tipi di dato che mi servivano (`DATE`, `TIME`, `NUMERIC` per i prezzi, vincoli `CHECK` per validare i valori enum come `sport` o `stato`);
- il driver ufficiale `pg` per Node.js e' maturo, leggero e non richiede un ORM pesante per un progetto di queste dimensioni.

**Perche' `pg` e non Prisma/Sequelize:** ho scelto il driver diretto (`pg`) invece di un ORM completo perche' con 4 tabelle e query non troppo complesse, scrivere SQL a mano rende molto piu' facile *spiegare* cosa succede riga per riga (utile in sede di discussione), mentre un ORM aggiunge un livello di astrazione (query builder, migration system) che avrebbe richiesto piu' tempo da giustificare e capire a fondo.

---

## 3. Perche' 3 container Docker separati

`docker-compose.yml` definisce tre servizi indipendenti: `db`, `backend`, `frontend`. Questa separazione rispecchia esattamente i tre livelli dell'architettura:

- Ogni servizio ha **la propria immagine Docker**, costruita da un proprio `Dockerfile`. Questo significa che posso aggiornare, riavviare o scalare un livello senza toccare gli altri due.
- Ogni servizio ha un **healthcheck**: il container non viene considerato "pronto" solo perche' e' partito, ma solo quando risponde correttamente a una richiesta di verifica (`pg_isready` per Postgres, una chiamata HTTP a `/api/health` per il backend, a `/healthz` per il frontend).
- Ho usato `depends_on` con la condizione `service_healthy` (non solo `service_started`): questo garantisce che il backend aspetti che Postgres sia *davvero* pronto ad accettare connessioni, non solo che il container Postgres sia partito (che sono due cose diverse: Postgres impiega qualche secondo per inizializzarsi anche dopo che il processo e' partito).

**Perche' comunque nel codice del backend c'e' anche un meccanismo di retry manuale (`attendiDatabase` in `index.js`)?** Perche' in produzione su Render i due servizi (backend e database) non condividono lo stesso `docker-compose.yml` e quindi non esiste un `depends_on` a livello di piattaforma: il backend potrebbe partire prima che il database gestito sia raggiungibile (ad esempio subito dopo un provisioning). Il retry con backoff rende il backend resiliente a questo scenario, invece di andare in crash al primo tentativo di connessione fallito.

---

## 4. Perche' il frontend e' servito da nginx e non da un server Node

**Cos'e' nginx, in parole semplici.** Nginx (si legge "engine-x") e' un **web server**: un programma il cui unico compito e' ricevere richieste HTTP e rispondere con dei file (HTML, CSS, JS, immagini) o smistare il traffico verso altri servizi. E' scritto in C, e' estremamente leggero e veloce, ed e' uno degli standard piu' usati al mondo per servire siti web statici (insieme ad Apache). Non esegue "logica applicativa" come farebbe Express: la sua unica specialita' e' prendere un file dal disco e mandarlo al browser il piu' velocemente possibile, oppure applicare regole di routing/redirect come quella che ho usato per React Router (vedi sotto).

Perche' mi serve, nel mio caso specifico: dopo che Vite compila il codice React in file statici pronti (`npm run build` produce una cartella `dist/` con `index.html`, file `.js` e `.css`), quei file non hanno piu' bisogno di essere "eseguiti" da Node: vanno semplicemente **distribuiti** al browser dell'utente. Usare nginx per questo compito, invece di lasciare acceso un server Node/Express anche solo per servire file statici, e' piu' efficiente e leggero.

Il `Dockerfile.frontend` usa una build **multi-stage**:
1. Nella prima fase (`FROM node:20-alpine AS build`) installo le dipendenze e lancio `npm run build`: Vite compila tutto il codice React/JSX in file statici (HTML, JS, CSS) ottimizzati.
2. Nella seconda fase (`FROM nginx:1.27-alpine`) copio *solo* quei file statici dentro un'immagine nginx, molto piu' leggera di un'immagine Node completa.

Il motivo e' che una volta compilato, il frontend React **non ha bisogno di eseguire JavaScript lato server**: e' semplicemente un insieme di file da servire. Usare nginx invece di lasciare Node acceso in produzione riduce le dimensioni dell'immagine, la superficie di attacco e il consumo di risorse - una pratica standard per le Single Page Application in produzione.

Il file `nginx.conf` contiene una regola importante: `try_files $uri $uri/ /index.html;`. Serve perche' React Router gestisce le rotte **lato client** (es. `/campi/3`): se un utente ricarica la pagina direttamente su quell'URL, nginx per default cercherebbe un file fisico `/campi/3` che non esiste e restituirebbe un 404. Questa regola dice a nginx "se non trovi il file, restituisci comunque `index.html`" e lascia che sia React Router a decidere cosa mostrare in base all'URL.

---

## 5. Perche' JWT invece di sessioni server-side

**JWT (JSON Web Token)** e' lo standard per fare autenticazione stateless nelle REST API: e' un token firmato digitalmente (nel mio caso con l'algoritmo di default della libreria `jsonwebtoken`, HMAC-SHA256, usando `JWT_SECRET` come chiave) che contiene al suo interno le informazioni sull'utente (id, ruolo, nome) in un formato leggibile ma non modificabile senza invalidare la firma. Il server non deve conservare da nessuna parte "chi e' loggato": gli basta verificare la firma del token ad ogni richiesta per fidarsi del suo contenuto.

Per l'autenticazione ho scelto i **JSON Web Token** invece di sessioni salvate in memoria/database sul backend, per un motivo strettamente legato al cloud-native: un backend che non mantiene stato in memoria (*stateless*) puo' essere riavviato, sostituito o scalato con piu' istanze senza che gli utenti vengano disconnessi o che serva un sistema di sessioni condivise (es. Redis). Il token contiene gia' tutte le informazioni necessarie (id utente, ruolo, nome), firmate con `JWT_SECRET`, e viene verificato ad ogni richiesta dal middleware `middleware/auth.js` senza bisogno di interrogare il database per sapere "chi e' loggato".

Le password non vengono mai salvate in chiaro: uso **bcrypt** con 10 round di salting (`SALT_ROUNDS = 10` in `routes/auth.js`), uno standard consolidato per l'hashing delle password che rende impraticabile il cracking tramite rainbow table o brute force su hardware comune.

---

## 6. Perche' questa struttura delle tabelle

Guardando `backend/schema.sql`:

- **`utenti`** ha un campo `ruolo` con vincolo `CHECK (ruolo IN ('utente','gestore','admin'))`: preferisco far rispettare i valori ammessi direttamente dal database (oltre che dal codice), cosi' anche in caso di bug applicativo non e' possibile inserire un ruolo non previsto.
- Il campo **`must_change_password`** e' la chiave del requisito "cambio password obbligatorio al primo accesso": quando il backend crea l'admin di default lo imposta a `TRUE`; il frontend legge questo flag nel token e reindirizza forzatamente alla pagina di cambio password (`App.jsx`, componente `LayoutProtetto`) finche' non viene cambiato.
- **`campi`** ha una foreign key `gestore_id` verso `utenti`, con `ON DELETE CASCADE`: se un gestore viene eliminato, i suoi campi vengono eliminati automaticamente, evitando righe orfane.
- **`prenotazioni`** e' la tabella piu' delicata: ha un vincolo **`UNIQUE (campo_id, data, ora_inizio)`**. Questo e' il punto cruciale per evitare la doppia prenotazione dello stesso slot: invece di fidarmi solo di un controllo fatto in JavaScript (che avrebbe una finestra di race condition se due richieste arrivano nello stesso istante), delego la garanzia di unicita' al database stesso, che la applica in modo atomico. Nel codice (`routes/prenotazioni.js`) intercetto l'errore Postgres `23505` (violazione di vincolo unique) e lo trasformo in un messaggio utente comprensibile ("slot gia' occupato").
- **`notifiche`** e' volutamente una tabella semplice (messaggio testuale + flag `letta`), pensata per essere generata dal backend ogni volta che cambia lo stato di una prenotazione (vedi `routes/prenotazioni.js`, dove la creazione di una prenotazione notifica il gestore, e la conferma/rifiuto notifica l'utente).

---

## 7. Come funziona la griglia degli slot orari

`GET /api/campi/:id/slot?data=YYYY-MM-DD` (in `routes/campi.js`) genera una griglia oraria fissa (08:00-23:00, slot da un'ora) e la confronta con le prenotazioni gia' presenti su quel campo in quella data che si trovano in stato `in_attesa` o `confermata` (le prenotazioni `rifiutata` o `annullata` liberano di nuovo lo slot). Il frontend (`CampoDettaglio.jsx`) colora ogni slot in base al risultato: verde/bianco se libero e cliccabile, arancione se in attesa di conferma, rosso se gia' confermato - cosi' l'utente vede la disponibilita' "in tempo reale" ogni volta che cambia data o dopo aver effettuato una richiesta.

---

## 8. Perche' questa organizzazione delle rotte frontend

In `App.jsx` ho separato:
- rotte pubbliche (`/login`, `/registrati`)
- rotte protette da autenticazione generica (`LayoutProtetto`, che reindirizza a `/login` se non c'e' utente, oppure a `/cambia-password` se il flag `must_change_password` e' ancora attivo)
- rotte protette anche da ruolo (`RottaRuolo`, usata per `/gestore` e `/admin`)

Questo pattern a componenti "wrapper" evita di ripetere la stessa logica di controllo in ogni singola pagina: ogni pagina si occupa solo della propria logica di business, mentre l'autorizzazione e' centralizzata.

La sidebar (`Sidebar.jsx`) mostra voci di menu diverse in base al ruolo (`vociMenu(ruolo)`), sia nella versione desktop (sidebar fissa a sinistra) sia in quella mobile (tab bar in basso), usando lo stesso array di voci per evitare di duplicare la logica di navigazione tra le due viste - cambia solo il CSS che le mostra (`@media (max-width: 860px)` in `style.css`).

---

## 9. Scelte di stile e design

Il file `style.css` definisce le variabili di tema richieste (`--colore-sfondo: #F5F0E8`, `--colore-primario: #2D6A4F`) come **CSS custom properties**, in modo da poterle riusare ovunque nell'interfaccia senza ripetere i codici colore sparsi nei vari componenti - se un domani volessi cambiare la palette, basterebbe modificare due righe. I colori per categoria sportiva (`COLORI_SPORT` in `routes/campi.js`) sono invece definiti lato backend e restituiti insieme ai dati del campo, cosi' la logica "che colore ha ogni sport" vive in un unico posto (il backend) invece di essere duplicata anche nel frontend.

Le icone vengono da **Tabler Icons via CDN** (link nel `<head>` di `index.html`): ho preferito un CDN a un pacchetto npm perche' per un progetto di questa scala evita di appesantire la build con un'intera libreria di icone quando ne uso poche decine.

---

## 10. Difficolta' incontrate e come le ho risolte

- **Race condition sulla prenotazione dello stesso slot**: inizialmente avevo pensato di controllare in JavaScript se lo slot fosse libero prima di inserirlo. Mi sono reso conto che questo approccio ha una finestra temporale in cui due richieste quasi simultanee potrebbero entrambe superare il controllo prima che una delle due scriva la riga. Ho risolto spostando la garanzia di unicita' nel database stesso (vincolo `UNIQUE`), che la applica in modo atomico indipendentemente da quanto codice applicativo gira sopra.
- **Container che partono in un ordine "giusto" ma non "pronto"**: `depends_on` di Docker Compose di base garantisce solo l'ordine di *avvio* dei container, non che il servizio all'interno sia gia' operativo. Ho dovuto aggiungere sia gli healthcheck con `condition: service_healthy` in `docker-compose.yml`, sia un retry applicativo nel backend (`attendiDatabase`) per il caso di Render, dove non esiste un `depends_on` a livello di piattaforma tra servizi diversi.
- **Routing lato client su un server di file statici**: ho scoperto che semplicemente facendo `vite build` e servendo i file con nginx di default, ricaricare una pagina interna (es. `/prenotazioni`) restituiva un 404, perche' nginx cercava un file fisico con quel nome. La soluzione e' stata la regola `try_files ... /index.html` in `nginx.conf`.

---

## 11-bis. Spiegazione completa del codice, file per file

Questa sezione ripercorre **ogni file** del progetto e spiega cosa fa, in ordine logico (prima il backend, poi il frontend). E' pensata per essere letta insieme al codice aperto a fianco.

### BACKEND

#### `backend/db.js`
Crea un **pool di connessioni** verso PostgreSQL usando la libreria `pg`. Un "pool" e' un insieme di connessioni gia' aperte e riutilizzabili: invece di aprire e chiudere una connessione al database ad ogni singola query (operazione lenta), il pool ne mantiene alcune pronte all'uso e le distribuisce alle query man mano che arrivano. La stringa di connessione (`DATABASE_URL`) viene letta dalle variabili d'ambiente, mai scritta nel codice. La riga sull'`ssl` serve perche' Render richiede una connessione cifrata (SSL) per il suo PostgreSQL gestito, mentre in locale (dentro docker-compose) non serve e andrebbe anzi in errore se forzata.

#### `backend/schema.sql`
Il file SQL "puro" che definisce le 4 tabelle (`utenti`, `campi`, `prenotazioni`, `notifiche`), i loro campi, i tipi di dato, i vincoli (`CHECK`, `UNIQUE`, `FOREIGN KEY`) e due indici pensati per velocizzare le query piu' frequenti (ricerca prenotazioni per campo+data, ricerca campi per sport). Ogni istruzione usa `CREATE TABLE IF NOT EXISTS`, quindi il file puo' essere eseguito piu' volte senza errori: se le tabelle esistono gia', non fa nulla.

#### `backend/middleware/auth.js`
Definisce due funzioni "middleware" di Express (funzioni che si inseriscono nella catena di gestione di una richiesta HTTP, prima che arrivi alla rotta vera e propria):
- `autentica`: legge l'header `Authorization: Bearer <token>`, verifica che il token JWT sia valido e non scaduto usando `jwt.verify()`, e se tutto e' a posto attacca i dati dell'utente (`{id, ruolo, nome, mustChangePassword}`) a `req.utente`, cosi' le rotte successive sanno chi sta chiamando senza dover rileggere il database.
- `richiedeRuolo(...ruoli)`: e' una "funzione che restituisce un middleware" (pattern comune in Express): controlla che `req.utente.ruolo` sia tra quelli ammessi, altrimenti risponde con errore 403 (permessi insufficienti).

#### `backend/routes/auth.js`
Gestisce registrazione, login e cambio password.
- `creaToken(utente)`: funzione di supporto che genera un JWT firmato con `JWT_SECRET`, valido 8 ore, contenente id/ruolo/nome/flag cambio password.
- `POST /register`: valida i campi in arrivo, controlla che l'email non sia gia' registrata, cifra la password con `bcrypt.hash()` (mai salvata in chiaro) e inserisce il nuovo utente sempre con ruolo `utente` (il ruolo gestore si assegna solo dall'admin, non e' auto-assegnabile in registrazione per motivi di sicurezza).
- `POST /login`: cerca l'utente per email, confronta la password inviata con l'hash salvato usando `bcrypt.compare()` (mai un confronto diretto di stringhe, perche' l'hash e' irreversibile), e se corrisponde genera un nuovo token.
- `PUT /cambia-password`: se l'utente ha ancora `must_change_password = true` (caso dell'admin al primo accesso) non richiede la vecchia password; altrimenti la verifica per sicurezza prima di permettere il cambio. Dopo il cambio, azzera sempre il flag `must_change_password`.
- `GET /me`: usata dal frontend ad ogni ricaricamento di pagina per recuperare i dati aggiornati dell'utente a partire dal token salvato, senza dover rifare il login.

#### `backend/routes/campi.js`
Gestisce l'elenco dei campi sportivi e la griglia di disponibilita'.
- `COLORI_SPORT`: una mappa statica sport → colore esadecimale, usata per colorare le card nel frontend in base alla categoria.
- `GET /`: elenco campi, con filtro opzionale `?sport=...` costruito dinamicamente nella query SQL solo se il parametro e' presente.
- `GET /:id`: dettaglio di un singolo campo (join con la tabella utenti per mostrare anche il nome del gestore).
- `GET /:id/slot?data=...`: e' la funzione che genera la **griglia oraria**. Costruisce prima un array di tutti gli slot possibili (08:00-23:00, un'ora ciascuno), poi interroga il database per sapere quali orari sono gia' occupati (stato `in_attesa` o `confermata`) in quella data su quel campo, e infine unisce le due informazioni: ogni slot risulta `libero`, `in_attesa` o `confermata`.
- `POST /`: creazione di un nuovo campo, riservata a gestori/admin (`richiedeRuolo`).
- `PUT /:id`: modifica di un campo esistente; controlla esplicitamente che chi modifica sia il gestore proprietario (o un admin), non basta avere il ruolo "gestore" in generale.
- `GET /gestore/miei`: elenco dei soli campi appartenenti al gestore autenticato (usato dalla sua dashboard).

#### `backend/routes/prenotazioni.js`
Il cuore logico dell'applicazione.
- `oraFine(oraInizio)`: piccola funzione che calcola l'orario di fine slot sommando un'ora a quello di inizio (gli slot durano sempre 60 minuti).
- `POST /`: crea una prenotazione con stato iniziale `in_attesa`. Subito dopo l'inserimento, crea automaticamente una riga nella tabella `notifiche` indirizzata al gestore del campo, per avvisarlo che c'e' una richiesta da valutare. Se l'inserimento fallisce per violazione del vincolo `UNIQUE` (codice errore Postgres `23505`), viene intercettato e trasformato in un messaggio "slot gia' occupato" invece di un generico errore 500: questo e' il punto in cui la sicurezza contro le doppie prenotazioni, garantita dal database, si traduce in un messaggio comprensibile per l'utente.
- `GET /mie`: prenotazioni dell'utente autenticato, con join su `campi` per mostrare nome e sport.
- `GET /gestore`: prenotazioni ricevute sui campi di proprieta' del gestore autenticato, con join anche su `utenti` per mostrare chi ha prenotato.
- `PUT /:id/stato`: usata dal gestore per confermare o rifiutare. Verifica che il gestore che fa la richiesta sia davvero il proprietario del campo coinvolto, aggiorna lo stato, e genera automaticamente una notifica per l'utente con un messaggio diverso a seconda dell'esito.
- `PUT /:id/annulla`: permette all'utente di annullare una propria prenotazione (non altrui: la query filtra sempre anche per `utente_id = req.utente.id`).

#### `backend/routes/notifiche.js`
Due rotte semplici: elenco delle notifiche dell'utente autenticato (le piu' recenti prima, limite 50) e segna-come-letta di una singola notifica.

#### `backend/routes/admin.js`
- `GET /stats`: esegue in parallelo (`Promise.all`) quattro query aggregate (conteggio utenti per ruolo, conteggio campi totali, conteggio prenotazioni per stato, conteggio campi per sport) per popolare la dashboard statistica dell'admin.
- `GET /utenti`: elenco completo di tutti gli utenti registrati.
- `PUT /utenti/:id/ruolo`: permette all'admin di cambiare il ruolo di un utente (es. promuovere un utente normale a gestore), con validazione che il nuovo ruolo sia uno dei tre ammessi.

#### `backend/index.js`
E' il punto di ingresso dell'intera applicazione backend, quello che viene eseguito per primo (`node index.js`).
- Configura Express, CORS (per permettere le chiamate dal frontend, che gira su un altro dominio/porta) e il parsing automatico del JSON in arrivo.
- Espone `GET /api/health`, che prova una query minima (`SELECT 1`) per verificare che il database sia raggiungibile: e' l'endpoint che Docker e Render usano per capire se il container e' "vivo" davvero, non solo avviato.
- Collega tutte le rotte (`/api/auth`, `/api/campi`, ecc.) definite nei file sopra.
- `attendiDatabase()`: prova a connettersi al database ripetutamente (fino a 20 tentativi, con pausa di 2 secondi tra uno e l'altro) prima di arrendersi. Serve perche', soprattutto su Render, il backend potrebbe partire prima che il database sia completamente pronto.
- `inizializzaSchema()`: legge ed esegue `schema.sql` ad ogni avvio, per creare le tabelle se non esistono ancora (non fa nulla se esistono gia').
- `creaAdminDiDefault()`: controlla se esiste gia' un utente con ruolo `admin`; se non esiste, ne crea uno con le credenziali lette dalle variabili d'ambiente (`DEFAULT_ADMIN_EMAIL`/`DEFAULT_ADMIN_PASSWORD`) e con `must_change_password = TRUE`, cosi' al primo accesso sara' obbligato a impostarne una nuova.
- `avvia()`: orchestra le tre funzioni sopra in ordine, e solo se vanno tutte a buon fine mette in ascolto il server Express sulla porta configurata. Se qualcosa fallisce in modo grave, il processo termina (`process.exit(1)`) invece di restare online in uno stato inconsistente.

---

### FRONTEND

#### `frontend/src/api.js`
Un piccolo "client HTTP" scritto a mano attorno a `fetch()`. Centralizza tre cose che altrimenti andrebbero ripetute in ogni pagina: l'URL base del backend (`VITE_API_URL`), l'aggiunta automatica dell'header `Authorization` con il token preso da `localStorage` se presente, e la gestione uniforme degli errori (se la risposta non e' `ok`, lancia un'eccezione con il messaggio di errore ricevuto dal backend). Espone tre funzioni comode: `api.get`, `api.post`, `api.put`.

#### `frontend/src/AuthContext.jsx`
Usa il **Context API** di React per condividere lo stato "chi e' loggato" a tutta l'applicazione senza doverlo passare manualmente come prop da un componente all'altro (evitando il cosiddetto "prop drilling"). Al primo caricamento della pagina, se c'e' un token salvato, richiama `GET /auth/me` per ripristinare la sessione (cosi' l'utente non deve rifare il login ad ogni refresh del browser). Espone `login()`, `logout()` e lo stato `utente` a chiunque usi l'hook `useAuth()`.

#### `frontend/src/main.jsx`
Il punto di ingresso del frontend: monta l'applicazione React nel `<div id="root">` di `index.html`, avvolgendola in `BrowserRouter` (abilita il routing) e `AuthProvider` (rende disponibile ovunque lo stato di autenticazione). Importa anche `style.css`, il foglio di stile globale.

#### `frontend/src/App.jsx`
Definisce tutte le rotte dell'applicazione con `react-router-dom`, spiegate in dettaglio nella sezione 8 di questo documento: rotte pubbliche, `LayoutProtetto` (richiede login, e forza il cambio password se necessario) e `RottaRuolo` (richiede anche un ruolo specifico, usata per `/gestore` e `/admin`).

#### `frontend/src/Sidebar.jsx`
Definisce due componenti che condividono la stessa lista di voci di menu (`vociMenu(ruolo)`, che cambia in base al ruolo dell'utente): `Sidebar` per la barra laterale desktop e `TabBar` per la barra in basso su mobile. E' `style.css` a decidere quale delle due mostrare in base alla larghezza dello schermo (vedi sotto).

#### `frontend/src/style.css`
Il foglio di stile globale. Definisce le variabili di tema (`--colore-sfondo`, `--colore-primario`, ecc.) come CSS custom properties, riusate in tutti gli altri stili. Contiene le regole per la sidebar, le card, i bottoni, la griglia degli slot orari (con colori diversi per libero/in attesa/confermato) e una media query (`@media (max-width: 860px)`) che nasconde la sidebar e mostra la tab bar quando lo schermo e' stretto (mobile).

#### `frontend/src/pages/Login.jsx` e `Registrati.jsx`
Form controllati (lo stato dei campi vive in `useState`, non nel DOM) che chiamano rispettivamente `POST /auth/login` e `POST /auth/register`. In caso di successo, salvano token e dati utente tramite `login()` del contesto di autenticazione e reindirizzano: il login controlla se serve il cambio password obbligatorio, la registrazione porta direttamente alla home.

#### `frontend/src/pages/CambiaPassword.jsx`
Form di cambio password, usato sia volontariamente sia in modo forzato. Se `utente.must_change_password` e' vero, nasconde il campo "vecchia password" (non serve, il flag stesso autorizza il cambio); altrimenti lo richiede. Dopo il salvataggio, aggiorna lo stato locale dell'utente e reindirizza alla home.

#### `frontend/src/pages/Home.jsx`
Mostra la lista dei campi con i filtri per sport. Ogni volta che cambia `sportSelezionato`, un `useEffect` rilancia la chiamata `GET /campi?sport=...` e aggiorna la lista mostrata. Ogni card e' cliccabile e porta al dettaglio del campo (`/campi/:id`).

#### `frontend/src/pages/CampoDettaglio.jsx`
Mostra i dettagli di un campo e la griglia degli slot orari per la data selezionata. Ha due `useEffect`: uno carica i dati del campo una sola volta (dipende solo da `id`), l'altro ricarica la griglia slot ogni volta che cambia la data selezionata. Cliccando su uno slot libero, chiama `POST /prenotazioni` e mostra un messaggio di conferma o di errore (es. se nel frattempo qualcun altro ha gia' occupato quello slot).

#### `frontend/src/pages/MiePrenotazioni.jsx`
Tabella delle prenotazioni dell'utente autenticato (`GET /prenotazioni/mie`), con colori diversi in base allo stato e un bottone "Annulla" visibile solo per le prenotazioni ancora `in_attesa`.

#### `frontend/src/pages/Notifiche.jsx`
Elenco delle notifiche dell'utente (`GET /notifiche`), con evidenziazione grafica di quelle non lette e un bottone per segnarle come lette (`PUT /notifiche/:id/letta`).

#### `frontend/src/pages/GestoreDashboard.jsx`
Dashboard riservata a gestori/admin, divisa in tre parti: un form per creare un nuovo campo (`POST /campi`), l'elenco dei propri campi (`GET /campi/gestore/miei`), e due tabelle di prenotazioni ricevute (`GET /prenotazioni/gestore`) - quelle ancora `in_attesa`, con i bottoni Conferma/Rifiuta, e lo storico delle altre.

#### `frontend/src/pages/AdminDashboard.jsx`
Dashboard riservata all'admin: card statistiche (numero di utenti per ruolo, campi totali, prenotazioni per stato) calcolate a partire da `GET /admin/stats`, e una tabella di gestione utenti (`GET /admin/utenti`) con un menu a tendina per cambiare il ruolo di ciascuno (`PUT /admin/utenti/:id/ruolo`).

#### `frontend/index.html`
Il file HTML "scheletro" che Vite usa come punto di partenza: contiene il `<div id="root">` dove React monta l'app, il link al CDN di Tabler Icons, e lo script che carica `main.jsx`.

#### `frontend/vite.config.js`
Configurazione minima di Vite: attiva il plugin ufficiale per React (supporto JSX e Fast Refresh, cioe' l'aggiornamento istantaneo del browser mentre si scrive codice) e imposta host/porta per lo sviluppo locale.

#### `frontend/nginx.conf` e `frontend/Dockerfile.frontend`
Spiegati in dettaglio nella sezione 4 di questo documento (build multi-stage e regola di fallback per il routing lato client).

---

## 11-ter. Riepilogo dei file di configurazione e infrastruttura

- **`docker-compose.yml`**: definisce i 3 servizi per l'ambiente locale, spiegato nella sezione 3.
- **`render.yaml`**: blueprint di deploy per Render, definisce database gestito + web service backend + static site frontend, con le variabili d'ambiente collegate automaticamente tra loro (es. `DATABASE_URL` preso direttamente dal database creato).
- **`.gitignore`** e **`.dockerignore`**: escludono da Git e dalle immagini Docker file che non devono mai finire nel repository o nell'immagine (`node_modules`, file `.env` con segreti, cartelle di build).
- **`.env.example`** (uno per backend, uno per frontend): documentano quali variabili d'ambiente servono, senza contenere valori reali segreti, cosi' chi clona il progetto sa cosa configurare.

## 12. Evoluzioni successive alla prima versione

Dopo la prima consegna del progetto sono state fatte diverse iterazioni, sia grafiche che funzionali, partendo da un confronto con un mockup di riferimento (repository di un altro studente con lo stesso tema d'esame). Le riporto qui in ordine, cosi' se il professore chiede "perche' questa scelta" ho gia' la risposta pronta.

**Tema grafico definitivo.** Inizialmente avevo provato anche un tema scuro (sfondo nero, accento ambra) ispirandomi ad un altro esempio di UI, ma il progetto e' poi tornato al tema chiaro color panna richiesto dalle specifiche originali, con i colori per sport allineati esattamente al mockup di riferimento (calcio verde `#2D6A4F`, tennis marrone terra battuta `#8B5E3C`, padel blu `#1E3A5F`, basket arancione `#E85D04`). Questi valori sono definiti sia lato backend (`COLORI_SPORT` in `routes/campi.js`, per i badge sui campi) sia lato frontend (`Home.jsx`, per i chip dei filtri e lo sfondo dinamico).

**Sfondo dinamico e chip colorato per sport (Home.jsx).** Quando si seleziona un filtro sport, lo sfondo dell'intera pagina cambia in una tinta chiara dello stesso colore (es. azzurro tenue per il padel), e il chip del filtro attivo si colora con il colore pieno di quello sport. Tecnicamente, questo viene fatto con un `useEffect` che imposta `document.body.style.backgroundColor` in base allo sport selezionato, e lo ripristina (stringa vuota, che fa ricadere sul valore di default dello stylesheet) quando si cambia filtro o si esce dalla pagina. Ho aggiunto anche una barra di ricerca che filtra i campi per nome in tempo reale, lato client (nessuna chiamata aggiuntiva al backend: il filtro per sport arriva gia' filtrato dal server, la ricerca per nome si applica in piu' sull'array gia' ricevuto).

**Selezione slot in due passaggi invece di prenotazione immediata (CampoDettaglio.jsx).** Nella prima versione, cliccare su uno slot libero inviava subito la richiesta di prenotazione. L'ho cambiato in un flusso a due passaggi: il click seleziona ed evidenzia lo slot (stato locale `slotSelezionato`), e solo premendo il bottone "Invia richiesta" parte effettivamente la `POST /prenotazioni`. Questo evita prenotazioni accidentali per un click sbagliato ed e' un pattern piu' comune nelle app di prenotazione reali (prima si sceglie, poi si conferma).

**Tipo di superficie come menu a tendina dipendente dallo sport (GestoreDashboard.jsx).** Il campo "tipo superficie" nel form di creazione campo era inizialmente testo libero; ora e' un menu a tendina le cui opzioni cambiano in base allo sport selezionato (mappa `SUPERFICI_PER_SPORT`): Padel → Indoor/Outdoor, Tennis → Terra battuta/Cemento/Erba sintetica, Calcio → Erba naturale/Erba sintetica, Basket → Parquet/Cemento/Sintetico. Cambiare lo sport nel form resetta automaticamente la superficie alla prima opzione valida per quello sport, per evitare combinazioni incoerenti (es. "Cemento" rimasto selezionato per un campo di calcio).

**Tab "Prossime/Passate" in MiePrenotazioni.jsx.** Le prenotazioni dell'utente vengono ora divise in due tab in base al confronto tra la data della prenotazione e la data odierna, invece di un'unica lista lunga.

**Tab "Non lette/Precedenti" e statistiche in Notifiche.jsx.** Ho aggiunto tre contatori in alto (totale, non lette, confermate) e la divisione in due tab. Poiche' la tabella `notifiche` non ha una colonna che distingue il "tipo" di notifica (conferma/rifiuto/attesa), ho scritto una piccola funzione `classificaNotifica()` che deduce il tipo dal testo del messaggio (che il backend genera sempre con lo stesso pattern, es. "...e' stata confermata"), evitando una migrazione dello schema per un'informazione che si puo' gia' dedurre in modo affidabile.

**Campanella notifiche con pannello a comparsa (NotificationBell.jsx).** Oltre alla pagina Notifiche completa, ho aggiunto un componente riutilizzabile con l'icona della campanella (mostrato nella Home) che, al click, apre un piccolo pannello con le ultime notifiche, senza cambiare pagina: da li' si puo' segnare una notifica come letta, oppure cliccare sulla notifica stessa per andare alla pagina "Le mie prenotazioni". Il pannello si chiude cliccando fuori, gestito con un listener su `mousedown` collegato a un `ref` del contenitore.

**Pagina Profilo.jsx.** Nuova pagina con una card di intestazione (iniziali, nome completo, email, telefono, ruolo), statistiche personali sulle prenotazioni (nascoste per l'admin, che non prenota campi) e un menu di navigazione rapida verso le altre sezioni, con logout in fondo.

**Home Admin separata dalla Dashboard Admin.** L'admin non vede piu' la griglia dei campi (non ha senso, lui non prenota): la rotta `/` lo reindirizza automaticamente a `/admin`, una nuova pagina (`AdminHome.jsx`) con statistiche generali, le ultime 5 prenotazioni e gli utenti piu' recenti. La vecchia `AdminDashboard.jsx` (gestione ruoli) e' stata spostata su `/admin/gestione` e trasformata in due tab, "Prenotazioni" (tutte quelle del sistema, nuovo endpoint `GET /api/admin/prenotazioni`) e "Utenti" (gestione ruoli, gia' presente prima). Per coerenza, ho tolto la voce "Prenotazioni" dal menu dell'admin (e protetto la rotta lato frontend), dato che semanticamente un admin non prenota un campo per se stesso.

**Credenziali admin semplificate.** Su richiesta, l'email dell'admin di default e' stata semplificata da `admin@matchspot.local` a semplicemente `admin` (nessuna chiocciola). Questo ha richiesto anche di cambiare il campo email del form di login da `type="email"` a `type="text"`, perche' la validazione nativa del browser sui campi `type="email"` avrebbe altrimenti rifiutato un valore senza `@` prima ancora di mandare la richiesta al backend.

**Campi anagrafici separati in registrazione.** Il modulo di registrazione, che inizialmente chiedeva un unico campo "nome e cognome", ora ha campi separati per nome, cognome, telefono (opzionale) ed email, coerentemente con lo schema anagrafico del mockup di riferimento. A livello di database questo ha richiesto due nuove colonne nella tabella `utenti` (`cognome`, `telefono`). Per non perdere i dati di chi aveva gia' usato l'app con lo schema precedente, invece di modificare solo la `CREATE TABLE` ho aggiunto anche due istruzioni `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, che si applicano in sicurezza anche a un database gia' esistente e popolato, senza bisogno di cancellare il volume Docker.



## 13. Possibili miglioramenti futuri (se richiesti in discussione)

- Aggiungere test automatici (es. Jest per il backend, Vitest/React Testing Library per il frontend) - non presenti in questa versione per limiti di tempo.
- Paginazione delle liste (campi, prenotazioni) quando i dati crescono.
- Refresh token / scadenza piu' sofisticata dei JWT (oggi scadono dopo 8 ore in modo fisso).
- Notifiche in tempo reale via WebSocket invece che tramite polling/refresh manuale della pagina.
- Rate limiting sulle rotte di login/registrazione per mitigare tentativi di brute force.

