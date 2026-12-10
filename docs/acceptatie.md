# Acceptatiecontrole — 10 december 2026

De implementatie staat op `feature/progressie-app`; `main` bevat alleen de expliciet goedgekeurde lege basiscommit. Er is niet samengevoegd, live gepubliceerd of naar een productiedatabase gemigreerd.

## Daadwerkelijk uitgevoerd

- `npm test`: **17 tests geslaagd**. Tijdelijke PostgreSQL-engine (PGlite), rollen en Supabase-identiteit lokaal gesimuleerd. De versiebeheerbare SQL-migratie zelf wordt volledig uitgevoerd.
- `npm run test:e2e -- --max-failures=2`: **20 tests geslaagd** in Chrome: tien routes op 1440 × 1000 en opnieuw op 360 × 800.
- `npm run build`: geslaagd, inclusief TypeScript-controle en `dist`-uitvoer.
- `git diff --check`: geslaagd.
- Screenshots van de gevulde interface bekeken op desktop en 360 px, waaronder alle vijf settypen. Geen horizontale overflow in de geteste schermen. Browsertoetsenbord, formulierlabels en directe routes na herladen gecontroleerd.

| Acceptatieroute                                                                                           | Lokale browser + PostgreSQL                                                                                                                               | Echte Supabase / Netlify                       |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1. Doel volgende week, 2/3 bewaren, herladen, 3/3 voltooien en terug naar 2/3; vier periodefilters        | Geslaagd, beide breedtes                                                                                                                                  | Nog open                                       |
| 2. Bankdrukken, extra gewicht bij pull-ups, plank, School, hervatten, herladen, vorige prestaties per set | Geslaagd; ook correctie naar 65 kg × 9 verwerkt in geschiedenis/grafiek en details via grafiekpunt                                                        | Nog open                                       |
| 3. Offline set afvinken, hervatten en opnieuw synchroniseren zonder dubbel record                         | Geslaagd met browsernetwerk offline; database bevat exact één set; SQL-test verstuurt dezelfde operaties opnieuw                                          | Nog open                                       |
| 4. Wishlist → lezen, pagina 80/240, eigen leesdatum in 2025, jaarfilter en status terugdraaien            | Geslaagd, inclusief behoud van pagina 80 na terugdraaien                                                                                                  | Nog open                                       |
| 5. E-commerce, deadline, twee taken en lesnotitie; één taak afvinken; archiveren/terugzetten              | Geslaagd; overige gegevens blijven intact                                                                                                                 | Nog open                                       |
| 6. Twee onafhankelijke browsersessies zien dezelfde accountdata; tweede account ziet ze niet              | Geslaagd met gesimuleerde Auth; SQL-RLS leest, wijzigt en verwijdert geen records van een ander account; accountoverschrijdende relaties worden geweigerd | Echte Auth en twee echte testaccounts nog open |
| 7. Back-up tweemaal importeren zonder dubbelen; ongeldig bestand laat bestaande gegevens intact           | Geslaagd in UI en SQL; ook een fout ná een geldige wijziging en een late foreign-key-fout rollen de hele transactie inclusief receipts terug              | Nog open                                       |
| 8. Productiebuild, vier secties, 360 px/desktop, directe routes na verversen                              | Build en lokale routes geslaagd; Netlify `dist` en SPA-rewrite via configuratietest gecontroleerd                                                         | Live rewrite en terugkeerlinks nog open        |

Aanvullend geslaagd: routine met vijf registratietypen, oefeningen omwisselen zonder direct de routine te wijzigen, afzonderlijk routine bijwerken, tijdinvoer, stopwatch hervatten na sectiewissel en 65 seconden verstreken tijd, rusttimer starten/overslaan/uitzetten, oefening hernoemen met behoud van prestaties, vaste gewichtbetekenis, geldige afgeronde sets, ongeldige datums en previewbeveiliging.

## Nog benodigde externe instellingen

Er staat geen `.env.local` met echte Supabase-configuratie in dit project en er zijn geen Supabase-/Netlify-variabelen in de beschikbare omgeving. Er is geen Netlify-site voor deze repository geconfigureerd of door deze werkzaamheden gepubliceerd. Daarom is er nog geen previewlink en wordt geen volledige cloudacceptatie geclaimd.

1. Maak voor deze app een eigen **Supabase-testproject** en later een afzonderlijk productieproject. Gebruik geen WaterScope-project.
2. Pas de migratie toe op het testproject. Stel lokaal `VITE_SUPABASE_URL` en `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` in.
3. Koppel `tijmenvr/persoonlijke_webapp` aan Netlify, zet Deploy Previews aan en configureer `PREVIEW_SUPABASE_URL` en `PREVIEW_SUPABASE_PUBLISHABLE_KEY` met het testproject. Zonder deze instellingen wordt de previewbuild geblokkeerd. Geen terugval op productie.
4. Configureer in Supabase Auth de concrete lokale/Netlify-terugkeerlinks en bevestigingsmails; maak twee persoonlijke testaccounts. Herhaal daarmee bovenstaande acht routes tegen de standaard Netlify-preview-URL.
5. Geef afzonderlijk akkoord voor samenvoegen, eerste livepublicatie en productiemigratie. Tot dat moment blijft de featurebranch open.

De exacte configuratiestappen en de veilige migratievolgorde voor latere updates staan in de README.
