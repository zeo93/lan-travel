# AI Travel Planner

Web app **mobile-first** (PWA) per pianificare viaggi: scegli destinazione e date, scopri luoghi **reali**, selezionali, vedili su una mappa con percorsi e ottieni un **itinerario organizzato automaticamente** giorno per giorno. Include un assistente AI (Claude) che conosce il tuo viaggio e può modificare l'itinerario.

> **Principio guida:** nessun orario, prezzo o indirizzo viene inventato. Se un dato non è presente nelle fonti, l'app lo dichiara ("Orari non disponibili"). Le durate di visita sono **stime per tipologia** e sono etichettate come tali.

## Stack

| Livello | Scelta |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 |
| Backend | Route Handlers di Next.js (`src/app/api/*`), validazione con **zod** |
| Database + Auth | Supabase (PostgreSQL + RLS) – **opzionale** |
| Mappe | Leaflet + tile OpenStreetMap (nessuna chiave) |
| Percorsi | OSRM (`routing.openstreetmap.de`: piedi / bici / auto) |
| Luoghi | OpenStreetMap via Overpass + Wikipedia GeoSearch/Wikidata + foto Wikimedia Commons |
| Meteo | Open-Meteo (previsioni 16 gg + storico anno precedente, etichettato) |
| AI | Anthropic Claude (tool use) – **opzionale**, solo lato server |
| PWA | `manifest`, service worker (shell offline, cache API e tile), icone generate |
| Test | Vitest |

## Avvio in locale

```bash
npm install
cp .env.example .env.local     # tutto opzionale
npm run dev                    # http://localhost:3000
npm test                       # test unitari
npm run build && npm start     # produzione (il service worker si attiva solo qui)
```

Senza alcuna variabile l'app funziona in **modalità locale**: luoghi, mappa, percorsi, meteo e itinerario funzionano; i viaggi sono salvati sul dispositivo; l'assistente AI e l'account sono disattivati (la UI lo indica).

## Variabili d'ambiente

| Variabile | Dove | A cosa serve |
|---|---|---|
| `ANTHROPIC_API_KEY` | **server** (mai nel browser) | Assistente AI e guida del luogo |
| `ANTHROPIC_MODEL` | server | Default `claude-sonnet-5-5` |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client | Account e sincronizzazione. Sono pubbliche per design: la sicurezza è nelle policy RLS |
| `CONTACT_EMAIL` | server | Contatto nello User-Agent verso OSM/Wikimedia (buona pratica) |
| `OVERPASS_ENDPOINTS` | server | Elenco (separato da virgole) di istanze Overpass alternative |

`GET /api/status` espone solo due booleani (AI e Supabase configurati), mai le chiavi.

## Collegare Supabase (database + autenticazione)

1. Crea un progetto su supabase.com.
2. **SQL Editor** → incolla ed esegui `supabase/schema.sql` (tabella `trips` + policy RLS: ognuno vede solo i propri viaggi).
3. **Project Settings → API**: copia *Project URL* e *anon public key* in `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. **Authentication → URL Configuration**: imposta *Site URL* (es. `https://tuo-dominio.vercel.app`) e aggiungi tra i *Redirect URLs* `https://tuo-dominio/` e `https://tuo-dominio/reset-password`.
5. **Authentication → Providers**: email è attivo di default; per **Google** e **Apple** inserisci le credenziali OAuth rispettive (richiedono account sviluppatore Google Cloud / Apple Developer).

Comportamento: i viaggi vivono sempre anche in `localStorage` (uso offline). Con login vengono sincronizzati su Supabase (merge per `updatedAt`); i viaggi creati da ospite vengono collegati all'account al primo accesso.

## Deploy su Vercel

1. Importa il repository su vercel.com (framework rilevato: Next.js).
2. In *Settings → Environment Variables* inserisci le variabili sopra (almeno `ANTHROPIC_API_KEY` e le due Supabase se le vuoi).
3. Deploy. L'app è installabile come PWA (Android: menu → *Installa app*; iOS: Condividi → *Aggiungi a Home*).

Nota: le route `/api/places` e `/api/chat` possono impiegare fino a ~60 s (`maxDuration`); su piani Vercel con limiti inferiori riduci il raggio di ricerca o usa il piano Pro.

## Architettura

```
src/
  app/                    pagine (App Router) + /api
    api/places            luoghi attorno a una coordinata (Overpass + Wikipedia, fusione e ranking)
    api/place-detail      articolo Wikipedia per sezioni + foto Commons
    api/route             percorsi OSRM    api/weather   meteo    api/geocode   città
    api/chat · api/guide  AI (Claude) con tool use e rate limit
  components/             UI riutilizzabile (ui.tsx), schede, mappa, tab del viaggio
  hooks/                  usePlaces (cache offline), useWeather
  lib/
    itinerary.ts          motore di pianificazione (puro, testato)
    openingHours.ts       parser orari OSM (restituisce "unknown" se non sicuro)
    tripOps.ts            operazioni immutabili sul viaggio (usate da UI e AI)
    server/               servizi esterni: overpass, wikipedia, places, weather, routing, ai
    schemas.ts            validazione zod        types.ts   modello dati
supabase/schema.sql       DB + RLS            tests/            Vitest
```

**Pagine:** Home · I miei viaggi · Nuovo viaggio · Viaggio (Scopri / Itinerario / Mappa / Meteo / AI) · Dettaglio luogo · Esplora (anche "vicino a me") · Mappa · Profilo · Login / Reset password · Condivisione (sola lettura).

**Algoritmo dell'itinerario** (`lib/itinerary.ts`): ripartizione dei giorni tra città → clustering k-means geografico con bilanciamento del carico (~6,5 h di visite/giorno) → assegnazione dei cluster ai giorni evitando i giorni di chiusura → ordinamento del percorso (nearest-neighbour + 2-opt) → pranzo a metà giornata, cena/serata in fondo → calcolo orari con tempi di spostamento, attese per l'apertura e avvisi (chiuso, fuori orario, giornata troppo piena). Modifica manuale: sposta su/giù, cambia giorno, rimuovi, "Riorganizza automaticamente".

**Assistente AI:** riceve viaggio, itinerario, meteo e candidati. Strumenti: `search_places` (eseguito sul server su dati reali), `add_places`, `remove_places`, `move_place`, `reorganize`, `exclude_places` (restituiti al client che li applica). Può usare solo id esistenti: gli id inventati vengono scartati.

## Limiti noti (onestà)

- **Overpass pubblico è spesso saturo.** Se non risponde, l'app mostra i luoghi da Wikipedia (monumenti, musei, parchi con foto e testi) e avvisa che ristoranti, orari e prezzi possono mancare. Per un uso intensivo usa un'istanza Overpass dedicata (`OVERPASS_ENDPOINTS`). *Nel sandbox di sviluppo gli endpoint Overpass non erano raggiungibili: il percorso OSM è coperto da test su dati di esempio, ma non l'ho potuto verificare dal vivo.*
- **Valutazioni utenti:** nessuna fonte aperta e gratuita affidabile → non mostrate.
- **Eventi e manifestazioni:** non inclusi (richiedono un'API dedicata con chiave, es. Ticketmaster/Eventbrite). Il punto di estensione è `lib/server/places.ts`.
- **Trasporto pubblico:** OSRM non lo supporta; il pulsante "Mezzi" apre Google Maps con il percorso.
- **Prezzi/orari:** compaiono solo se presenti su OSM. "Probabilmente gratuito" è dedotto dalla tipologia (belvedere, parchi, chiese…) e va verificato.
- **Notifiche:** promemoria locali mostrati all'apertura dell'app; per notifiche push ad app chiusa serve un server push (Web Push + Supabase Edge Function).
- **Condivisione:** link in sola lettura con i dati nell'URL (nessun backend). La co-modifica in tempo reale non è implementata.
- **Offline:** viaggi, itinerario e ultimi luoghi caricati sono consultabili offline; mappe solo per le aree già visualizzate.

## Verso Capacitor (app nativa)

Dati e logica sono separati dalla UI (`lib/*` puro, persistenza dietro `storage.ts`, geolocalizzazione e notifiche via API web standard). Per Capacitor: `output: "export"` non è possibile con le route API, quindi servi il frontend statico da Capacitor e punta `fetch("/api/...")` all'URL del deploy (variabile di base-URL da introdurre in `lib/api.ts`), poi sostituisci Notification/Geolocation con i plugin Capacitor.

## Attribuzioni

© OpenStreetMap contributors (ODbL) · Wikipedia e Wikimedia Commons (CC BY-SA, autore e licenza mostrati accanto alle foto) · Open-Meteo (CC BY 4.0).
