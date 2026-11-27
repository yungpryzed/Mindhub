# MindHub - Backend Architecture & Guidelines

Questo documento descrive l'architettura attuale del backend di MindHub e le regole fondamentali da seguire per estenderlo o modificarlo. È progettato per essere fornito come contesto a un'AI per garantire che il nuovo codice rispetti i pattern, lo stack e le convenzioni stabilite nel progetto.

## 1. Stack Tecnologico
- **Runtime & Framework**: Node.js con Express.js.
- **Database**: PostgreSQL (driver nativo `pg`). **NESSUN ORM pesante** (no Prisma, TypeORM, ecc.). Tutte le query sono scritte in SQL grezzo.
- **Autenticazione**: JWT (JSON Web Tokens) tramite la libreria `jsonwebtoken`.
- **Altro**: Vanilla JavaScript (CommonJS), `dotenv` per le variabili d'ambiente, `cors`, `bcryptjs` per l'hashing delle password.

## 2. Architettura (Pattern MVC / Controller-Service)
Il backend applica una **rigorosa separazione delle responsabilità**:

### Entry Point (`index.js`)
- Inizializza Express, configura CORS e il parsing JSON (include un handler globale per i payload malformati).
- Monta i router sotto percorsi specifici (es. `/auth`, `/contents`, `/tmdb`).
- Contiene una route `/health` per il monitoraggio.

### Configurazione DB (`backend/config/db.js`)
- Esporta un `Pool` di connessioni PostgreSQL. Gestisce automaticamente la restituzione delle connessioni al pool e l'SSL in produzione.

### Routes (`backend/routes/`)
- Definiscono gli endpoint HTTP e associano i middleware (es. `authMiddleware`).
- Delegano l'esecuzione ai Controller. **Nessuna logica di business qui.**

### Controllers (`backend/controllers/`)
- **Ruolo**: Gestiscono esclusivamente il routing HTTP. Estraggono parametri, body e user ID dalla request (`req`), chiamano il Service corrispondente e inviano la response HTTP (`res`).
- **Error Handling**: Usano blocchi `try/catch`. Gli errori lanciati dai Service vengono intercettati qui e inviati al client (es. `res.status(error.status || 500)`).
- **Regola**: NESSUNA query al database o logica di business complessa deve risiedere nei controller.

### Services (`backend/services/`)
- **Ruolo**: Cuore pulsante della logica di business. Eseguono le validazioni avanzate e le query al DB tramite `pool.query`.
- **Gestione Errori**: In caso di errore (es. permessi negati, record non trovato), i Service lanciano errori customizzati assegnandovi un codice HTTP (es. `const err = new Error("Not found"); err.status = 404; throw err;`).
- **Transazioni SQL**: Le operazioni che comportano mutazioni di stato complesse o multiple (es. la funzione `mergeToFolder`) **devono** essere avvolte in transazioni SQL esplicite (`BEGIN`, `COMMIT`, `ROLLBACK`).

### Middleware (`backend/middleware/`)
- `authMiddleware.js`: Si posiziona davanti alle rotte protette. Estrae il token JWT dall'header `Authorization: Bearer <token>`, lo verifica e, se valido, inietta il payload decodificato in `req.user`.

## 3. Moduli Principali Attuali
1. **Auth (`authRouter`, `authController`, `authService`)**: Gestione registrazione, login, hashing password e generazione token JWT.
2. **Contents (`contentRouter`, `contentController`, `contentService`)**:
   - CRUD per tutti i tipi di contenuti dell'utente (note, liste, ricette, film, musica, box/cartelle).
   - Implementa una `PERMISSION_MATRIX` che definisce rigorosamente la gerarchia dei contenuti (es. un film non può essere inserito in una cartella di ricette).
   - Supporta operazioni avanzate: *bulk move*, *reorder*, aggiornamento stato recensioni e *merge* in nuove cartelle.
3. **TMDB (`tmdbRouter`, `tmdbController`, `tmdbService`)**:
   - Integrazione con l'API esterna di The Movie Database.
   - Effettua la ricerca unificata (`searchMulti`) per film e serie.
   - Arricchisce i risultati con informazioni sulla durata e sulle piattaforme di streaming (`watch/providers`).

## 4. Regole d'Oro per lo Sviluppo (AI Instructions)
- **Mantieni il Pattern**: Qualsiasi nuova funzionalità deve rispettare il flusso: Router -> Controller -> Service. Mai saltare un livello.
- **SQL Grezzo e Funzionalità Avanzate**: Continua a usare query SQL grezze con parameter binding (`$1`, `$2`) per prevenire SQL injection. Sfrutta costrutti avanzati di PostgreSQL come le CTE (Common Table Expressions) o operatori `JSONB` per risolvere trasformazioni dati complesse al livello del database.
- **Resilienza API Esterne**: Le chiamate verso API esterne **devono** essere implementate usando `Promise.allSettled` (per evitare che il fallimento di una singola fetch blocchi tutto) e **devono** prevedere timeout stretti tramite `AbortSignal`.
- **Tipizzazione / JSDoc**: Anche se il progetto usa Vanilla JavaScript, ogni nuova funzione complessa deve essere accompagnata da annotazioni JSDoc o avere firme estremamente chiare per limitare l'ambiguità.
- **Nessun Commento Inutile**: Evita commenti banali (es. `// chiama la funzione`). Documenta solo la logica di business complessa, le decisioni architetturali o il "perché" dietro un'implementazione non ovvia.
- **Error Handling Centralizzato**: Non "inghiottire" gli errori e non fare log-and-forget. Tutti gli errori di backend devono risalire ai controller o a un middleware di gestione errori centralizzato.
