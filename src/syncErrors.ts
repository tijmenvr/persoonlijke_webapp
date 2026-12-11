type SyncError = { code?: string; message?: string };
export function syncErrorMessage(error: unknown) {
  const e = error as SyncError | null;
  if (e?.code === "PGRST202" || e?.code === "PGRST205")
    return "Supabase mist de benodigde tabellen of functies in de API-cache. Open supabase/setup.sql en voer het volledige bestand uit in de Supabase SQL Editor als het project leeg is. Zijn de tabellen al aangemaakt? Voer dan NOTIFY pgrst, 'reload schema'; uit. Klik daarna op Synchroniseer. Je lokale wijzigingen blijven bewaard.";
  return `Opslaan/ophalen mislukt: ${e?.message || "Onbekende fout"}. Probeer opnieuw via ‘Synchroniseer’.`;
}
