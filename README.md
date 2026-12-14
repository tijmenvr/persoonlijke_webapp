# Mijn progressie

Nederlandstalige persoonlijke tracker met Taken, Fitness, Boeken en School. React, TypeScript, Vite en Supabase. Kalenderdagen gebruiken Europe/Amsterdam. De kleurrollen voor donker en licht staan centraal in `src/styles.css`; DM Sans voor inhoud, Manrope voor koppen.

## Lokaal starten en Supabase koppelen

Node.js 22.18+ en npm. Werk in deze map **Personal tracker**.

1. Open `.env.local` in VS Code. Dit bestand is aangemaakt en wordt door Git genegeerd. De publieke project-URL staat al goed:

   ```dotenv
   VITE_SUPABASE_URL=https://euvhgdeagojnwoyhtbts.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=VUL_HIER_JE_PUBLISHABLE_KEY_IN
   ```

2. Vervang uitsluitend `VUL_HIER_JE_PUBLISHABLE_KEY_IN` door de **publishable key** van project `euvhgdeagojnwoyhtbts` (Supabase-dashboard → Settings → API Keys). Geen databasewachtwoord, secret key of service-role key. `.env.example` bevat uitsluitend voorbeeldwaarden.
3. Stop de ontwikkelserver met **Ctrl+C** in de terminal en start opnieuw:

   ```powershell
   npm run dev
   ```

   Open de lokale URL die Vite toont (normaal http://localhost:5173). Bij eerste installatie: `npm ci`.

4. Zonder ingevulde key verschijnt een concrete configuratiemelding. **Lokaal verdergaan** bewaart gegevens alleen in deze browser. Accountgegevens worden afzonderlijk opgeslagen; lokale gegevens worden niet stilzwijgend naar een account gekopieerd. Gebruik export/import om ze bewust over te zetten.
5. Stel in Supabase **Authentication → URL Configuration** de Site URL en toegestane terugkeerlink in: lokaal `http://localhost:5173/taken`; gebruik bij een andere poort die poort. Voeg later de exacte eigen preview-/productielink met `/taken` toe. Schakel e-mailauthenticatie en bevestigingsmails in.

## Tabellen aanmaken via de SQL Editor

**De uitvoering blijft aan de eigenaar. Er is door deze wijziging niets op productie uitgevoerd.** Controleer bovenaan het dashboard de projectreferentie `euvhgdeagojnwoyhtbts`.

Voor een **leeg project**: open elk bestand, kopieer de volledige inhoud en voer die in de SQL Editor uit, in deze volgorde:

1. `supabase/migrations/202612100001_initial.sql`
2. `supabase/migrations/202612110001_tasks_fitness_weight.sql`
3. `supabase/migrations/202612110002_security.sql`

Als migratie 1 al is toegepast, voer alleen de nog ontbrekende migraties 2 en 3 uit. Als migraties 1 en 2 al aanwezig zijn, is uitsluitend migratie 3 nodig. Voer de eerste migratie niet opnieuw over bestaande tabellen uit. Maak vóór een productie-update een back-up. Test beide bestanden eerst op een afzonderlijk testproject. Productiemigratie en merge naar `main` vereisen apart akkoord; deze instructies voeren niets uit.

De tweede migratie is additief: bestaande doelen, boeken, workouts, trainingssets en School blijven behouden. De oorspronkelijke doelvelden blijven bestaan; dag/week worden in de interface Taken, maand/jaar Langetermijntaken. Een optionele positie bewaart de taakvolgorde. Bestaande records zonder positie hebben een vaste ID-volgorde. Er wordt niets naar een archief verplaatst. De nieuwe tabel `body_weights` heeft eigenaar-RLS en maximaal één meting per account/dag. De bestaande transactionele RPC's worden uitgebreid; RLS en samengestelde foreign keys blijven actief.

De directe PostgreSQL-URL is alleen voor vertrouwde databasegereedschappen. Voor de SQL Editor is geen verbindingsstring nodig. Sla nooit een databasewachtwoord op in `VITE_*`, browsercode, Git of logs.

## Oefeningenbibliotheek

Bron: https://github.com/yuhonas/free-exercise-db, **Unlicense** (publiek domein). Vastgelegde versie: `1932bd844ae839ec2d9bcdc95be43f49636ee0d4`. Alle **880** bruikbare bronrecords zijn geïmporteerd als compacte metadata zonder afbeeldingen. Daarnaast blijven twee bestaande, afzonderlijke oefeningen beschikbaar (Dead hang en Farmer hold): 882 keuzes bij een nieuw account.

- Versie en telling: `src/data/exercises-source.meta.json`; licentie: `src/data/EXERCISES-LICENSE.txt`.
- Reproduceerbaar ophalen van exact deze versie: `node scripts/import-exercises.mjs`.
- Stabiele UUID's; exacte bekende oefeningen gebruiken de oorspronkelijke IDs. Naam-/type-/gewichtbetekenisvergelijking voorkomt extra kopieën bij herimport. Werkelijke varianten blijven afzonderlijk.
- De bibliotheek staat in de lokale appbundle en accountcache. Zoeken gebruikt Nederlandse/Engelse aliassen, spiergroep en materiaal. Resultaten worden per 35 getoond; recent gebruikte oefeningen eerst.
- Bankdrukken gebruikt totaalgewicht/herhalingen; pull-ups extra gewicht/herhalingen; plank seconden; farmer holds gewicht per hand/seconden. Eigen oefeningen blijven beschikbaar voor uitzonderingen.

## Fitness en berekeningen

Een **workout** is een herbruikbaar schema (`routines` in de bestaande opslag). Een uitgevoerde training (`workouts`) krijgt eigen oefeningen/sets. Schemawijzigingen veranderen eerdere sessies niet. De sessieduur komt uit `startedAt` en `endedAt`; de rusttimer en oefenstopwatch hebben afzonderlijke bediening en opslag.

Progressie vergelijkt vandaag plus de voorgaande 27 kalenderdagen met de 28 dagen daarvoor; beide perioden staan met exacte datums op het scherm. Alleen afgevinkte werksets uit afgeronde trainingen tellen. Per oefening/variant en vaste gewichtbetekenis worden de beste gewichten bij hetzelfde aantal herhalingen vergeleken. Bij meerdere gedeelde herhalingsaantallen wordt het hoogste gedeelde aantal gekozen; de details noemen die basis. De mediaan van één verandering per oefening vormt de indicatie per primaire spiergroep. 60 × 8 → 65 × 8 is +8,3%. Een ontbrekende meting is nooit nul. Lichaamsgewicht-/tijdoefeningen tonen losse ontwikkelingen met gelijke vergelijkingsbasis en tellen niet mee in het gezamenlijke gewichtspercentage.

Lichaamsgewicht staat onder Fitness → Gewicht, inclusief Nederlandse komma-invoer, datum, bewerken, verwijderen, een tijdlijn met meetpunten, periodeverandering en export/import. Dagen zonder meting worden niet ingevuld of geïnterpoleerd.

## Tests

```powershell
npm test
npm run test:e2e
npm run build
```

Unit-/SQL-tests gebruiken een tijdelijke PGlite-database met een echte PostgreSQL-engine. De migraties draaien ongewijzigd. Een upgradeproef vult de eerste database, voert de tweede migratie uit en vergelijkt alle bestaande records. RLS wordt met twee gesimuleerde identiteiten getest; dit test geen echte Supabase Auth.

Playwright start een afzonderlijke test-API op `127.0.0.1:54329` en Vite op poort **5184**, zodat een eigen ontwikkelserver op 5173 kan blijven draaien. De tests gebruiken tijdelijke accounts/gegevens en Chrome op 1440 × 1000 en 360 × 800. Auth en REST zijn lokaal gesimuleerd; de SQL is echt. Details en beperkingen: `docs/acceptatie.md`. Fouttraces staan in `test-results` en worden niet gecommit.

## Opslag en back-up

Persoonlijke gegevens en wachtrijen worden per account lokaal bewaard. **Gesynchroniseerd** verschijnt pas na databasebevestiging. Bij netwerkuitval: **Lokaal bewaard**; synchronisatie wordt bij verbinding, focus en periodiek herhaald. De app moet voor offline invoer al geopend zijn; dit is geen volledig offline geïnstalleerde PWA.

Instellingen bevat JSON-export/import van alle twaalf tabelsoorten, inclusief lichaamsgewicht. Oude exports zonder `body_weights` blijven leesbaar. De import valideert velden en relaties vooraf en is transactioneel. Gelijke IDs worden bijgewerkt, overige records blijven bewaard. Synchroniseer vóór import. Exports bevatten persoonlijke gegevens. Uitloggen verwijdert de lokale accountkopie; bij ongesynchroniseerde wijzigingen vraagt de app eerst bevestiging.

## Git, previews en publicatie

De update met sporttypen, meetnotities en Updates staat op de featurebranch. Start de geïsoleerde lokale preview met `npm run preview:local` en open **http://127.0.0.1:5194/fitness**. Je kunt kiezen voor **Lokaal verdergaan**, of de tijdelijke voorbeelden bekijken met `anna@example.invalid` / `test-password-123`. De preview gebruikt uitsluitend een lokale PostgreSQL-testengine en gesimuleerde aanmelding; er is geen verbinding met productie. Stoppen wist de testdatabase; lokale browsergegevens blijven op dit apparaat staan. Stop de preview voordat je browsertests draait: beide gebruiken testpoort 54329.

Voor deze update moet later, na expliciet akkoord, **202612110003_sports_notes_ideas.sql** worden uitgevoerd, ná de drie voorgaande migraties en vóór de frontend-update. De migratie bewaart bestaande records, accepteert legacy krachttrainingen zonder sporttype, voegt privé ideeën en gewichtsnotities toe en bewaart Cardio/HYROX als sessiesnapshots. Een verwijderregistratie voorkomt dat oude offline wijzigingen een verwijderde uitvoering opnieuw aanmaken; een import met dezelfde verwijderde training-ID herstelt die uitvoering daarom ook niet. Een eigen herbruikbaar schema blijft behouden. Deze migratie is alleen lokaal getest en nog niet op productie toegepast. Gebruik voor bestaande installaties nooit opnieuw `setup.sql`.

Voor de update Financiën, Bucketlist en Boeken moet daarna, ook na akkoord en vóór de frontend-update, **202612140001_finance_bucketlist_books.sql** worden uitgevoerd. Deze migratie is additief: nieuwe tabellen `transactions` en `destinations` met eigenaar-RLS, een unieke importvingerafdruk per account (dubbele afschriftregels worden overgeslagen), en boeken krijgen de status `unfinished` en een optionele omslag. Bestaande records blijven ongewijzigd. Bestanden (PDF, CSV, Excel, EPUB) worden uitsluitend lokaal in de browser verwerkt.

HYROX bevat de zestien door de gebruiker opgegeven stappen en doelen; er worden geen officiële divisiegewichten aangeboden. Trainingsgewichten zijn vrij in te vullen. Cardio-afstand is optioneel; tempo wordt uitsluitend met een positieve afstand en verstreken tijd berekend. Notities van een gewichtsmeting staan alleen achter het grafiekpunt. **Updates** opent vanuit Instellingen; de primaire onderbalk behoudt vier onderdelen.

Repository: https://github.com/tijmenvr/persoonlijke_webapp. Gebruik de bestaande `feature/progressie-app`; behoud conventionele commits (`feat: ...`). Geen automatische merge of productiedeploy. Nieuwe migraties krijgen nieuwe bestanden; wijzig toegepaste migraties niet.

De bestaande Netlify-afspraken blijven gelden: productiebranch `main`, build `npm run build`, uitvoermap `dist`, SPA-rewrite via `netlify.toml`. Deploy Previews moeten een **afzonderlijk Supabase-testproject** gebruiken met `PREVIEW_SUPABASE_URL` en `PREVIEW_SUPABASE_PUBLISHABLE_KEY`. Een ontbrekend of met productie identiek previewproject blokkeert de build; er is geen terugval op productie. `VITE_APP_URL` wordt op Netlify afgeleid van `URL`/`DEPLOY_PRIME_URL`. Productie gebruikt `VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY` van het hierboven genoemde persoonlijke project.

Een previewlink is beschikbaar zodra Netlify voor de repository is gekoppeld en Deploy Previews met testinstellingen zijn geconfigureerd. Eerst migraties na eigenaarakkoord, daarna de nieuwe frontend; verwijder oude kolommen pas in een latere migratie.

## Fout: functie of tabel ontbreekt in de schema-cache

Bij `PGRST202` of `PGRST205` zijn de benodigde functies/tabellen nog niet beschikbaar via de Data API. Controleer het juiste project. Voor een **leeg project** kun je nu één bestand volledig uitvoeren in de SQL Editor: `supabase/setup.sql`. Dit bundelt alle migraties in één transactie en ververst daarna de API-cache. Het weigert herinstallatie als de basistabellen al bestaan, zodat bestaande gegevens niet worden overschreven. Opnieuw genereren: `node scripts/prepare-supabase.mjs`.

Zijn de tabellen al aangemaakt? Probeer eerst:

```sql
NOTIFY pgrst, 'reload schema';
```

Als alleen de uitbreiding ontbreekt, voer uitsluitend `202612110001_tasks_fitness_weight.sql` uit, gevolgd door bovenstaande cacheverversing. Klik daarna in de app op **Synchroniseer**. De lokale wachtrij blijft bij deze fout behouden; je hoeft gegevens niet opnieuw in te voeren of uit te loggen.

## Fitnessagenda en weergave

Fitness opent met **Agenda**. De maand heeft maandag als eerste weekdag, markeringen voor afgeronde trainingen, maandpijlen, horizontale swipe en Vandaag. Verticale beweging wisselt geen maand. Sessies horen bij hun startdag in Europe/Amsterdam, ook als zij na middernacht eindigen. De naam, starttijd, duur en uitgevoerde sets zijn via die dag te openen. Prestatie-indicaties blijven bereikbaar onder de agenda.

**Trainingen** toont de opgeslagen workouts direct, met Start, een bewerk-/duplicatiemenu en Workout maken onderaan. Een lopende sessie kan worden hervat of na bevestiging verwijderd; schema en eerdere sessies blijven bewaard. Alle verwijderingen gaan door dezelfde transactionele wachtrij, ook wanneer er nog offline wijzigingen zijn.

**Gewicht ? Alle metingen** toont alle metingen van nieuw naar oud en een terugknop. De oude fout ontstond doordat de tekstwaarde all naar een getal werd omgezet en daarna een ongeldige datum werd geformatteerd. Deze waarde komt niet meer in de datumberekening terecht. Een lege lijst, oude meetdatums en Nederlandse decimalen zijn getest; een ophaalfout biedt Opnieuw proberen zonder de lokale kopie te verwijderen.

**Instellingen ? Weergave** wisselt direct tussen Donker (zwart) en Licht (wit), beide met oranje accent. De voorkeur staat op dit apparaat onder progressie:theme en wordt in index.html v??r de stylesheet toegepast. Zonder voorkeur is het thema donker. Accenttekst en focus op wit gebruiken een donkerder oranje voor contrast; primaire oranje knoppen hebben zwarte tekst. De tabellen en opgeslagen accountgegevens veranderen niet; er is voor deze update geen migratie nodig.

Mobiele voorbeelden: [donkere agenda](docs/screenshots/fitness-agenda-dark-360.png) en [lichte agenda](docs/screenshots/fitness-agenda-light-360.png).

## Beveiligingsreview voor publicatie

Zie [het beveiligingsrapport](docs/beveiligingsreview.md) voor de bevindingen, testbewijzen en resterende dashboardcontroles. De review verandert geen productie-instellingen of echte gegevens.

De nieuwe additieve migratie 202612110002_security.sql begrenst bulkverzoeken en maakt database-/functierechten expliciet. Voer deze eerst op het testproject uit; productie uitsluitend na akkoord. Daarna kan de nieuwe frontend worden uitgerold. Voor een reeds ingericht project worden de eerdere migraties en setup.sql niet opnieuw uitgevoerd.

De frontend gebruikt nu PKCE voor e-mailbevestiging en wachtwoordherstel. Gedeelde links met een direct sessietoken worden genegeerd. Vraag voor herstel een nieuwe link aan in dezelfde browser waarin je hem opent. Er is geen registratiebeperking of CAPTCHA toegevoegd; die instellingen blijven een afzonderlijke dashboardkeuze.

Nieuwe builds genereren dist/_headers met CSP, anti-framing, no-referrer, noodzakelijke bron- en netwerktoestemming en cachebeleid. De CSP kent alleen de backend van die build. De thema-initialisatie staat in public/theme-init.js en Zod werkt zonder runtime codegeneratie. Preview-builds vereisen de eigen HTTPS-testbackend en DEPLOY_PRIME_URL; een productiebuild vereist een geldige eigen URL en publieke sleutel. De build weigert bekende geheime sleutels in VITE-variabelen, waaronder oude service_role-JWTs.

Aanvullende lokale controles:

```powershell
node scripts/security-scan.mjs
npm audit
npm run test:e2e -- --config=playwright.security.config.ts
```

De laatste opdracht maakt een geisoleerde productiebuild met een tijdelijke lokale test-API; zij test geen echte Supabase-e-mails of Netlify-edge. Run daarna npm run build om de gewone build opnieuw te maken. De scanner toont uitsluitend bestand/regel/type; publieke project-URL en publishable key zijn bij dit ontwerp verwacht. Scanresultaten zijn geen algemene garantie tegen ieder mogelijk geheim.
