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
