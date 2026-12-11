# Acceptatiecontrole — 11 december 2026

Wijzigingen op `feature/progressie-app`, remote `tijmenvr/persoonlijke_webapp`. Geen merge, productiedeploy of migratie op het echte Supabase-project uitgevoerd. De lokale configuratie bevat de gevraagde publieke URL en een publishable-keyplaceholder; `.env.local` wordt door Git genegeerd.

## Daadwerkelijk gecontroleerd

- `npm test`: 26 tests. Beide migraties uitgevoerd in een tijdelijke PGlite-database (echte PostgreSQL-engine, lokaal gesimuleerde Supabase-identiteiten).
- `npm run test:e2e -- --max-failures=2`: 36 Chrome-tests; 18 routes op desktop 1440 × 1000 en opnieuw op mobiel 360 × 800.
- `npm run build`: TypeScript en Vite-productiebuild.
- `git diff --check` en controle op zichtbare proef-/demoteksten.
- Screenshots op 360 px en desktop bekeken. Geen horizontale overflow in geteste routes. Toetsenbordfocus en gesimuleerde schermtoetsenbordruimte gecontroleerd.

| Route           | Werkelijk lokaal getest                                                                                                                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Taken           | Aanmaken met titel/Enter, afvinken, herladen met dezelfde positie/status, heropenen, kruisje, ongedaan maken en verplaatsen; `/doelen` verwijst naar `/taken`                                                         |
| Workouts        | “Maandag – Upper body” met bankdrukken en pull-ups samenstellen, geplande sets instellen, dupliceren, starten, loggen en hervatten                                                                                    |
| Sessieduur      | Virtuele klok 65 + 60 seconden; na navigeren en herladen 00:02:05; afronden bevriest duur, ook na herladen; volgende sessie toont vorige sets                                                                         |
| Settypen        | Totaalgewicht, per hand, extra lichaamsgewicht, herhalingen en tijd; wisselen van oefening en onafhankelijk schema bijwerken; rusttimer en oefenstopwatch hervatten                                                   |
| Bibliotheek     | Nederlandse/Engelse bankdrukzoekterm, spiergroep/materiaalfilters; 880 bronrecords en unieke IDs; tweede import/start levert geen duplicaten op                                                                       |
| Progressie      | Tijdelijke 60 kg × 8 en 65 kg × 8 geven +8,3%, 1 bijdrage, set-IDs/datums en berekening; correctie naar 66 geeft +10%; verwijdering geeft geen percentage; niet-afgevinkte/onvoltooide/ongelijke sets tellen niet mee |
| Lichaamsgewicht | 87,5 invoeren, dezelfde dag bijwerken, corrigeren naar 87,1, grafiekpunt, geschiedenis, herladen, JSON-export en verwijderen; oude exports blijven leesbaar                                                           |
| Boeken          | Alle drie groepen op één pagina, wishlist → lezen → gelezen, pagina 80/240, eigen leesdatum, status terugdraaien behoudt voortgang                                                                                    |
| School          | Vak, deadline, losse taken, notitie, afvinken, herladen, archiveren en terugzetten                                                                                                                                    |
| Isolatie        | Twee browsers/accounts; SQL-RLS voor lezen/bijwerken/verwijderen op alle tabelsoorten; verboden eigenaarinserts en accountoverschrijdende relaties                                                                    |
| Migratiebehoud  | Eerst oude migratie + bestaande maandtaak/teller, boek, workout/schema, oefeningen en sets; daarna nieuwe migratie; alle bestaande records exact behouden                                                             |
| Back-up/offline | Identiek bestand tweemaal zonder dubbelen, ongeldig bestand laat data intact; offline afgevinkte set komt eenmaal in PostgreSQL                                                                                       |

## Externe controles blijven open

Deze tests bewijzen geen werking van echte Supabase Auth, e-mail, een fysieke telefoonvergrendeling of Netlify-hosting. De timerberekening gebruikt werkelijke start-/eindtijden; navigeren, tijdsprongen en herladen zijn wel getest. Fysieke iOS-/Android-toetsenborden zijn niet beschikbaar.

De gebruiker vult de publishable key in `.env.local` zelf in en voert de SQL zelf uit. Bij een leeg project: eerst `supabase/migrations/202612100001_initial.sql`, daarna `supabase/migrations/202612110001_tasks_fitness_weight.sql`. Als de eerste al is toegepast, uitsluitend de tweede. Eerst valideren op een apart Supabase-testproject. Er is geen echte projectmigratie uitgevoerd.

Er is geen Netlify-preview beschikbaar in de bestaande projectconfiguratie. Netlify en het afzonderlijke preview-testproject moeten nog worden ingesteld volgens README. Productiemigratie, merge en publicatie blijven onder apart eigenaarakkoord vallen.

## Aanvullende controle: ontbrekende Supabase-functies

Op 11 december 2026 retourneerden de publiek geauthenticeerde Data API-controles op het ingestelde project `PGRST205` voor `goals` en `body_weights`, en `PGRST202` voor `get_progress`. Er zijn geen echte gegevens opgehaald of aangepast. De projectinrichting is daardoor nog niet via de API beschikbaar; ontbrekende migraties en een verouderde cache moeten in de SQL Editor worden opgelost.

`supabase/setup.sql` bundelt de bestaande migraties voor een leeg project, met één transactie, een herinstallatiebeveiliging en een schema-cacheverversing. Het bestand is lokaal getest; uitvoering op Supabase blijft bij de eigenaar. De app toont bij `PGRST202`/`PGRST205` concrete instructies en bewaart de wachtrij.

Aanvullend: 28 unit-/SQL-tests en de build slagen. De herstelroute wordt afzonderlijk op desktop en 360 px getest: schrijven met ontbrekende RPC, herladen met dezelfde lokale taak/wachtrij, vervolgens exact één keer synchroniseren na API-herstel.

## Mobiele agenda en twee thema’s — 11 december 2026

Fitness heeft nu precies drie navigatieopties: Agenda, Trainingen en Gewicht. De agenda toont afgeronde sessies op hun startdag in Europe/Amsterdam. Workoutschema’s blijven afzonderlijke records; eerdere sessies worden niet gewijzigd. Deze update vereist geen nieuwe migratie en wijzigt geen productiegegevens.

De fout bij Gewicht → Periode → Alle metingen is vóór de wijziging gereproduceerd in Chrome op 360 px: `RangeError: Invalid time value`, ook met een lege `body_weights`-lijst. Oorzaak: `Number('all')` werd afgetrokken van een datum; het resultaat werd daarna met `toISOString()` geformatteerd. De keuze voor alle records is nu gescheiden van die datumberekening. De volledige lijst biedt een terugknop, lege melding en opnieuw proberen bij een ophaalfout.

Nieuwe browsercontroles draaien op 1440 × 1000 en 360 × 800:

- Donker en licht op alle vier secties, juiste achtergrond/tekst/color-scheme, voorkeur na herladen, toetsenbordfocus.
- Eerdere maand, twee sessies op één dag, 23:45-start met einde na middernacht, gelogde sets, horizontale swipe, verticale beweging zonder maandwissel, Vandaag.
- Opgeslagen upper-body-workout starten met de juiste oefeningen/sets, 65 seconden verstreken tijd, thema wisselen met behoud van invoer, herladen/hervatten, afronden met vaste duur en één agenda-item.
- Verwijderen annuleren/bevestigen, offline setwijziging in de wachtrij, synchroniseren/herladen zonder terugkeer van de sessie; schema en eerdere training blijven aanwezig.
- Alle metingen met nul, één en drie bestaande records, een oude datum uit 2025, Nederlandse komma-invoer, nieuwste eerst, terugnavigatie; gegevens blijven aanwezig na een tijdelijke API-fout en Opnieuw proberen.
- Toevoegen onder beide taakgroepen, afvinken/herladen/heropenen/verwijderen; lege zoek-/invoervelden zonder placeholders. Bestaande boeken- en Schoolroutes blijven onderdeel van de regressiesuite.

De kleurrollen, tekstcontrast (minimaal 4,5:1), noodzakelijke invoerranden (minimaal 3:1), zwarte tekst op oranje knoppen en voorkeur vóór het laden van de stylesheet zijn met unitcontroles geverifieerd. De voorkeur staat uitsluitend op het apparaat; accountgegevens worden niet omgezet.

Visueel bekeken: [donkere mobiele agenda](screenshots/fitness-agenda-dark-360.png) en [lichte mobiele agenda](screenshots/fitness-agenda-light-360.png), dezelfde dag en tijdelijke testgegevens. Geen horizontale overflow in de geteste schermen. Fysieke telefoonvergrendeling en een hardwaretoetsenbord op iOS/Android zijn niet nagebootst; klokverspringing, navigeren en herladen wel.

Definitieve controle voor deze update: **54 browsertests geslaagd** (27 routes op beide breedtes), **28 unit-/SQL-tests geslaagd**, `npm run build` en `git diff --check` geslaagd. Testdata is lokaal en tijdelijk; er zijn in deze update geen productiemigraties uitgevoerd.

## Beveiligingsreview voor eerste publicatie

Zie [beveiligingsreview.md](beveiligingsreview.md) voor de bevindingen, eigenaar-RLS, geteste herstelroutes, beperking van de lokale testomgeving en de noodzakelijke handmatige publicatiecontroles. Nulmeting: 28 unit-/SQL-tests en 54 browsertests geslaagd. Na reparaties: 32 unit-/SQL-tests, 70 browsertests en 2 aanvullende productiebuildtests met afgedwongen beveiligingsheaders geslaagd. Ook npm audit, geheimenscan en normale build zijn gecontroleerd. De beveiligingsmigratie 202612110002_security.sql was ten tijde van die review uitsluitend lokaal getest; zij is bij de daaropvolgende publicatie met apart akkoord toegepast.

## Sporttypen en compacte overzichten — feature-update

Uitgangspunt: productiecommit 802b52e op feature/progressie-app, schone werkmap. Geen productiewijzigingen of productiemigraties voor deze update.

- 37 unit-/PostgreSQL-tests geslaagd: tempo (5 km/25 min = 5:00 min/km, fietsen km/u, roeien min/500 m), ontbrekende afstand, zestien standaardonderdelen, ongeldige tussentijden, behoud van oude records, versie-1-back-ups zonder ideeën, eigenaar-RLS, schema-snapshots en verwijderde uitvoeringen die niet terugkomen bij achterstallige nieuwe operatie-ID's of kindrecords.
- 88 browsertests geslaagd op 1440 × 1000 en 360 × 800. Bestaande krachtworkouts starten/hervatten, vorige sets/timers, Cardio met en zonder afstand, volledige HYROX-simulatie (verversen/hervatten, dubbel tikken), los station en eigen schema met gewijzigde volgorde/doelen/gewicht. Twee uitvoeringen op dezelfde dag: één verwijderen tijdens offlinegebruik, daarna herladen/synchroniseren en controle vanuit tweede browsersessie; schema/dagmarkering blijven intact.
- Gewicht met 0/1/3 metingen, notitie via toetsenbord en meetpunt, herladen, export/herimport; boeken tussen lijsten, pagina-invoer en gelezen boek met alleen titel naar notitiedetail; Updates toevoegen/bewerken/afronden; beide thema's na herladen, geen horizontale overflow of bedekte onderste actie. Laatste boeken-/verwijder-/themacontroles afzonderlijk opnieuw uitgevoerd na de laatste vormgevingsaanpassing.
- 2 aanvullende tests van de productiebuild met afgedwongen CSP/headers geslaagd, inclusief login, netwerk, Google-fonts, grafiek, thema en directe route. npm run build geslaagd. Geen zichtbare placeholders of meetpunt-uitleg meer in de bron. Geen geheimen aangetroffen bij de scan.

Alle account- en migratieproeven gebruiken PGlite met gesimuleerde Supabase-identiteiten A/B; dit zijn geen echte cloudaccounts. De extra verwijderregistratie staat onder RLS in app_private en wordt niet geëxporteerd. De nieuwe migratie **202612110003_sports_notes_ideas.sql** wacht op expliciet productieakkoord en moet vóór deze frontend-update worden toegepast.

Gekozen oplevering: lokale preview via `npm run preview:local`, **http://127.0.0.1:5194/fitness**, met tijdelijke voorbeeldgegevens. Geen online preview met productiegegevens. De preview houdt een geladen training offline bruikbaar; zonder netwerk een nieuwe HTTP-pagina openen wordt niet door een serviceworker ondersteund. Een echt tweede toestel/cloudaccount is voor deze update niet getest.
