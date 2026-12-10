# Mijn progressie

Nederlandstalige persoonlijke tracker met Doelen, Fitness, Boeken en School. React, TypeScript, Vite en Supabase. De werknaam staat centraal in `src/config.ts` (`APP_NAME`). Alle kalenderdagen gebruiken Europe/Amsterdam; weken beginnen op maandag.

De interface heeft één vast donker logboekthema. De vijf kleuren staan uitsluitend in `src/styles.css`. Invoer, timers en tellers gebruiken gelijkbrede cijfers; gewone lijsten staan direct op de achtergrond. Bekijk de [mobiele training](docs/screenshots/training-360.png) en [School op desktop](docs/screenshots/school-desktop.png). Deze screenshots bevatten uitsluitend tijdelijke testgegevens.

## Lokaal starten

Vereist: Node.js 22.18+ en npm. Open deze map, niet een ander project.

```powershell
npm ci
npm run dev
```

Open http://localhost:5173. Zonder configuratie verschijnt een uitleg en een knop **Bekijk lokale proefmodus**. Proefgegevens staan alleen in deze browser en zijn geen echte accountgegevens. De app werkt voor normale accountgegevens met onderstaande Supabase-instellingen. Gebruik op een telefoon voor offline invoer een HTTPS-preview; de lokale ontwikkelserver is voor de laptop.

## Supabase: eigen projecten voor deze app

Gebruik twee nieuwe, afzonderlijke projecten: `progressie-productie` en `progressie-test`. Gebruik geen WaterScope-database. De SQL bevat elf persoonlijke tabellen, RLS voor alle tabellen, samengestelde foreign keys met `user_id`, invoercontroles en transactionele RPC's. `sync_receipts` voorkomt opnieuw uitvoeren van dezelfde wijziging na een verbroken verbinding.

1. Maak de projecten aan in het [Supabase-dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor** in het **testproject** en voer `supabase/migrations/202612100001_initial.sql` volledig uit. Dit is de eerste migratie voor een leeg project. Voer haar niet opnieuw uit over bestaande tabellen. Productie pas instellen/migreren na expliciet akkoord.
3. Kopieer **Project URL** en **publishable key** uit de projectinstellingen. Alleen deze publieke waarden mogen naar de frontend. Gebruik geen `service_role`, secret key of databasewachtwoord.
4. Kopieer `.env.example` naar `.env.local` en vervang de voorbeeldwaarden door die van het **testproject**:

```dotenv
VITE_SUPABASE_URL=https://jouw-testproject.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_jouw_testkey
VITE_APP_URL=http://localhost:5173
```

5. Herstart `npm run dev`. Maak via **Account aanmaken** een persoonlijk account en bevestig de e-mail. In Supabase Auth moet de e-mailprovider aanstaan. Controleer ook SMTP/rate limits wanneer bevestigingsmails niet aankomen. Een tweede testaccount dient om afscherming te verifiëren.
6. Stel bij **Authentication → URL Configuration** de Site URL en toegestane terugkeerlinks in. Lokaal: `http://localhost:5173/doelen`. Preview: `https://deploy-preview-<PRNUMMER>--<SITENAAM>.netlify.app/doelen`. Productie: `https://<SITENAAM>.netlify.app/doelen`. Gebruik de eigen site, geen algemeen Netlify-wildcard. Herstel van wachtwoorden loopt via dezelfde terugkeerlink.

Bij gebruik van de Supabase CLI kan dezelfde migratie met `supabase link --project-ref <TESTPROJECTREF>` en `supabase db push` naar het testproject. Controleer altijd de projectref. **Productiemigraties vereisen vooraf expliciet akkoord.**

## Netlify en GitHub

Repository: https://github.com/tijmenvr/persoonlijke_webapp. `main` bevat de goedgekeurde lege basis; de app blijft op `feature/progressie-app` met een pull request naar `main`. Er wordt niet automatisch samengevoegd of naar productie gepubliceerd.

Koppel in Netlify deze GitHub-repository via **Add new project → Import an existing project → GitHub**. Stel `main` in als productiebranch, buildcommando `npm run build`, uitvoermap `dist`. `netlify.toml` legt die build en een SPA-rewrite vast zodat `/fitness` en `/school` ook na verversen werken. Schakel Deploy Previews voor pull requests in. Omdat `main` nog leeg is, bevat deze branch nog geen publiceerbare app. Keur de eerste livepublicatie afzonderlijk goed vóór samenvoegen of een productie-deploy.

Stel de volgende waarden in bij **Environment variables**, scope **Builds**:

| Variabele                          | Productiecontext            | Deploy Preview / branch-deploy                                                                      |
| ---------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`                | URL eigen productieproject  | Productie-URL mag beschikbaar blijven als vergelijkingswaarde; wordt hier niet als backend gebruikt |
| `VITE_SUPABASE_PUBLISHABLE_KEY`    | Publieke productiekey       | Niet nodig; wordt hier niet gebruikt                                                                |
| `PREVIEW_SUPABASE_URL`             | Niet nodig                  | URL van het afzonderlijke testproject                                                               |
| `PREVIEW_SUPABASE_PUBLISHABLE_KEY` | Niet nodig                  | Publieke key van het testproject                                                                    |
| `VITE_APP_URL`                     | Bij voorkeur niet instellen | Bij voorkeur niet instellen                                                                         |

Netlify levert de standaard-URL via `URL` en de preview-URL via `DEPLOY_PRIME_URL`. De app gebruikt die bij het bouwen voor de Auth-terugkeerlinks. Een expliciete `VITE_APP_URL` is optioneel, maar mag in previews nooit naar productie wijzen. Omgevingswijzigingen vragen een nieuwe build.

Een preview-build zonder het aparte Supabase-testpaar wordt **geblokkeerd** en valt nooit terug op de productievariabelen. Ook een herkenbaar gelijke productie-/test-URL wordt geweigerd. Bekijk de Deploy Preview op je telefoon en laptop vóór je toestemming geeft voor samenvoegen. Na het koppelen verschijnt de previewlink bij het pull request.

## Tests

```powershell
npm test
npm run test:e2e
npm run build
```

`npm test` gebruikt een tijdelijke PGlite-database in geheugen (echte PostgreSQL-engine). De migratie draait ongewijzigd; alleen `auth.users`, rollen en `auth.uid()` worden voor de test opgezet. Getest worden onder andere RLS per tabel, verboden accountoverschrijdende koppelingen, idempotente updates en volledig transactioneel herstel na een late importfout.

`npm run test:e2e` start automatisch een lokale test-API op `127.0.0.1:54329` en Vite op poort 5173. Hiervoor moeten deze poorten vrij zijn. De test-API simuleert Supabase Auth en de REST/RPC-laag, gebruikt wel de echte SQL-migratie en is **uitsluitend testcode**; ze wordt niet in `dist` opgenomen. De tests voeren de acht acceptatieroutes op desktop (1440 px) en mobiel (360 px) uit. Ze gebruiken uitsluitend tijdelijke testaccounts en testdata. Dit bewijst geen werking van echte Supabase Auth, e-mail of Netlify-hosting.

De browserconfiguratie gebruikt een lokaal geïnstalleerde Chrome (`channel: chrome`). Ontbreekt Chrome, installeer die of kies lokaal een Playwright-browser en pas het kanaal aan. Fouttraces staan in `test-results` en worden niet gecommit.

Voor de echte omgeving moeten dezelfde routes nog worden gecontroleerd met twee eigen testaccounts, twee onafhankelijke browsersessies, een offline training en een Netlify-preview. Zie `docs/acceptatie.md` voor de werkelijke teststatus.

## Opslag, offline en back-up

Wijzigingen krijgen stabiele UUID's en worden per account lokaal bewaard. **Gesynchroniseerd** verschijnt pas na databasebevestiging. Bij netwerkuitval blijft de status **Lokaal bewaard**; bij terugkomst, vensterfocus en periodiek wordt opnieuw geprobeerd. Een actieve training en timers worden ook na herladen hervat. Tijdens offline werken moet de app al geopend zijn; dit is geen volledig offline geïnstalleerde PWA.

In **Instellingen** kun je alle elf tabellen van de vier secties als JSON exporteren en importeren. Het hele bestand wordt vooraf gevalideerd, inclusief onderlinge verwijzingen en dubbele ID's. Gelijke ID's worden bijgewerkt, overige records blijven bestaan. Import gebeurt in één databasetransactie; een ongeldige record of verwijzing rolt de hele transactie terug. Synchroniseer lokale wijzigingen vóór import. Bewaar exports privé: ze bevatten je persoonlijke gegevens.

Uitloggen verwijdert de lokale accountkopie. Bij nog niet gesynchroniseerde wijzigingen vraagt de app eerst bevestiging. Gebruik export om die desgewenst veilig te stellen. Accountgegevens en trainingsconcepten hebben een eigen opslagnaam per account. Bij gelijktijdige bewerking van dezelfde record geldt de laatst door de database verwerkte wijziging; dit is een persoonlijke tracker zonder samenwerkeditor.

## Latere updates en behoud van gegevens

Maak iedere update op een aparte featurebranch, voer tests en build uit, push en open een pull request. Beoordeel de Netlify Deploy Preview met het testproject. Laat de huidige productieversie beschikbaar. Merge naar `main`, eerste livepublicatie en productiemigraties alleen na expliciet akkoord.

Nieuwe migraties krijgen een nieuw bestand; wijzig eenmaal toegepaste migraties niet. Test eerst op het testproject. Rol uitbreidingen achterwaarts compatibel uit: **eerst additieve migratie na akkoord, daarna de nieuwe app**, terwijl de oude app met de uitgebreide database blijft werken. Verwijder of hernoem oude kolommen pas in een latere migratie wanneer geen oude appversie ze nog gebruikt. Maak vóór productiemigraties ook een databaseback-up. Frontend terugrollen kan dan zonder persoonlijke gegevens te verwijderen.
