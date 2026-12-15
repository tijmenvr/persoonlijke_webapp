import { readFile, writeFile } from "node:fs/promises";
const migrations = [
  "202612100001_initial.sql",
  "202612110001_tasks_fitness_weight.sql",
  "202612110002_security.sql",
  "202612110003_sports_notes_ideas.sql",
  "202612140001_finance_bucketlist_books.sql",
  "202612150001_bank_link.sql",
  "202612150002_bank_grants.sql",
  "202612160001_finance_school_extras.sql",
];
const parts = [];
for (const name of migrations) {
  const sql = await readFile(
    new URL(`../supabase/migrations/${name}`, import.meta.url),
    "utf8",
  );
  parts.push(
    `-- Bron: supabase/migrations/${name}\n${sql
      .replace(/^begin;\s*$/gim, "")
      .replace(/^commit;\s*$/gim, "")
      .trim()}`,
  );
}
const header = `-- Installatie voor een LEEG persoonlijk Supabase-project.
-- Gegenereerd met node scripts/prepare-supabase.mjs; bronmigraties blijven leidend.
-- Open de SQL Editor van euvhgdeagojnwoyhtbts en voer dit hele bestand uit.
-- Alles is één transactie: bij een fout worden geen gedeeltelijke tabellen aangelegd.
-- Bestaande tabellen worden niet verwijderd of overschreven.
begin;
do $check$
begin
 if to_regclass('public.goals') is not null then
  raise exception 'Basistabellen bestaan al. Stop: voer setup.sql niet opnieuw uit. Voer alleen nog niet toegepaste migraties in volgorde uit (zie README), tot en met 202612160001_finance_school_extras.sql. Bestaat alles al, voer NOTIFY pgrst, ''reload schema''; uit.';
 end if;
end $check$;
`;
await writeFile(
  new URL("../supabase/setup.sql", import.meta.url),
  `${header}\n${parts.join("\n\n")}\n\n-- Laat de Data API de nieuwe functies en tabellen herkennen.\nnotify pgrst, 'reload schema';\ncommit;\n`,
);
console.log("supabase/setup.sql staat klaar; niets op Supabase uitgevoerd.");
