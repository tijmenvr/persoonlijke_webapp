// Lokale herkenning van tegenpartijen en categorieën. Er gaat niets naar externe diensten.
// Formaten: ABN AMRO/SEPA-omschrijvingen (/TRTP/…/NAME/…/REMI/…), BEA (betaalpas), GEA (geldautomaat),
// eCom/Apple Pay, iDEAL en incasso's (CSID/MARF), plus betaalproviders (Adyen, Mollie, …).
export const spendCategories = [
  "Wonen",
  "Boodschappen",
  "Horeca",
  "Vervoer",
  "Abonnementen",
  "Verzekeringen",
  "Winkelen",
  "Sport & gezondheid",
  "Reizen",
  "Studie",
  "Overig",
  "Te controleren",
];
/** Telt niet als uitgave of inkomen in het budget. */
export const neutral = ["Overboeking", "Terugbetaling"];
export const categories = [...spendCategories, "Inkomen", ...neutral];
const legacy: Record<string, string> = {
  "Eten & drinken": "Horeca",
  "Energie & water": "Wonen",
  Belastingen: "Wonen",
  "Gezondheid & sport": "Sport & gezondheid",
  Onderwijs: "Studie",
  Sparen: "Overboeking",
};
/** Oude categorienamen tonen in de nieuwe indeling, zonder opgeslagen gegevens te wijzigen. */
export const normCategory = (c: string) => legacy[c] || c;

// Bekende bedrijven (kleine letters, deel van de naam) → nette naam + categorie.
const known: [RegExp, string, string][] = [
  [/albert ?heijn|\bah to go\b|\bah\b(?= ?\d| )/, "Albert Heijn", "Boodschappen"],
  [/jumbo/, "Jumbo", "Boodschappen"],
  [/\blidl\b/, "Lidl", "Boodschappen"],
  [/\baldi\b/, "Aldi", "Boodschappen"],
  [/\bplus\b/, "PLUS", "Boodschappen"],
  [/dirk van den broek|\bdirk\b/, "Dirk", "Boodschappen"],
  [/\bspar\b/, "Spar", "Boodschappen"],
  [/\bcoop\b/, "Coop", "Boodschappen"],
  [/picnic/, "Picnic", "Boodschappen"],
  [/vomar/, "Vomar", "Boodschappen"],
  [/hoogvliet/, "Hoogvliet", "Boodschappen"],
  [/ekoplaza/, "Ekoplaza", "Boodschappen"],
  [/flink|getir|crisp/, "Flitsbezorging", "Boodschappen"],
  [/thuisbezorgd|takeaway/, "Thuisbezorgd", "Horeca"],
  [/uber ?eats/, "Uber Eats", "Horeca"],
  [/deliveroo/, "Deliveroo", "Horeca"],
  [/mcdonald/, "McDonald's", "Horeca"],
  [/burger king/, "Burger King", "Horeca"],
  [/\bkfc\b/, "KFC", "Horeca"],
  [/starbucks/, "Starbucks", "Horeca"],
  [/domino/, "Domino's", "Horeca"],
  [/new york pizza/, "New York Pizza", "Horeca"],
  [/febo/, "FEBO", "Horeca"],
  [/restaurant|caf[eé]\b|eetcaf|snackbar|bakkerij|lunchroom|bistro|brasserie|grand caf|pizzeria|sushi|kebab|shoarma|\bbar\b|kroeg/, "", "Horeca"],
  [/ns groep|\bns\b|ns-|ns reizigers/, "NS", "Vervoer"],
  [/ov-?chipkaart|translink|ov ?pay/, "OV-chipkaart", "Vervoer"],
  [/\bgvb\b|\bret\b|\bhtm\b|arriva|connexxion|\bqbuzz\b|\bebs\b|keolis|hermes/, "Openbaar vervoer", "Vervoer"],
  [/\bshell\b/, "Shell", "Vervoer"],
  [/\besso\b/, "Esso", "Vervoer"],
  [/\bbp\b/, "BP", "Vervoer"],
  [/tango|tinq|texaco|totalenergies|\bavia\b|gulf/, "Tankstation", "Vervoer"],
  [/q-?park|parkeren|parkmobile|easypark|yellowbrick|interparking/, "Parkeren", "Vervoer"],
  [/\buber\b(?! ?eats)|bolt\.eu|\bbolt\b/, "Taxi", "Vervoer"],
  [/swapfiets/, "Swapfiets", "Vervoer"],
  [/\banwb\b/, "ANWB", "Vervoer"],
  [/greenwheels|mywheels|felyx|check\b|go sharing/, "Deelvervoer", "Vervoer"],
  [/netflix/, "Netflix", "Abonnementen"],
  [/spotify/, "Spotify", "Abonnementen"],
  [/disney/, "Disney+", "Abonnementen"],
  [/videoland/, "Videoland", "Abonnementen"],
  [/apple\.com|itunes|icloud/, "Apple", "Abonnementen"],
  [/google|youtube/, "Google", "Abonnementen"],
  [/prime video|amazon prime/, "Amazon Prime", "Abonnementen"],
  [/\bhbo\b|\bmax\b/, "HBO Max", "Abonnementen"],
  [/\bkpn\b/, "KPN", "Abonnementen"],
  [/vodafone/, "Vodafone", "Abonnementen"],
  [/odido|t-mobile/, "Odido", "Abonnementen"],
  [/ziggo/, "Ziggo", "Abonnementen"],
  [/simyo|lebara|youfone|ben\.nl|\btele2\b|hollandsnieuwe/, "Telefoon", "Abonnementen"],
  [/chatgpt|openai/, "ChatGPT", "Abonnementen"],
  [/anthropic|claude\.ai/, "Claude", "Abonnementen"],
  [/adobe/, "Adobe", "Abonnementen"],
  [/microsoft|xbox/, "Microsoft", "Abonnementen"],
  [/playstation|sony interactive/, "PlayStation", "Abonnementen"],
  [/zilveren kruis/, "Zilveren Kruis", "Verzekeringen"],
  [/\bcz\b|cz groep/, "CZ", "Verzekeringen"],
  [/\bvgz\b/, "VGZ", "Verzekeringen"],
  [/menzis/, "Menzis", "Verzekeringen"],
  [/\bohra\b/, "Ohra", "Verzekeringen"],
  [/\bdsw\b/, "DSW", "Verzekeringen"],
  [/centraal beheer/, "Centraal Beheer", "Verzekeringen"],
  [/\bfbto\b/, "FBTO", "Verzekeringen"],
  [/interpolis/, "Interpolis", "Verzekeringen"],
  [/univ[eé]/, "Univé", "Verzekeringen"],
  [/ditzo/, "Ditzo", "Verzekeringen"],
  [/\binshared\b/, "InShared", "Verzekeringen"],
  [/verzeker/, "", "Verzekeringen"],
  [/vattenfall/, "Vattenfall", "Wonen"],
  [/eneco/, "Eneco", "Wonen"],
  [/essent/, "Essent", "Wonen"],
  [/greenchoice/, "Greenchoice", "Wonen"],
  [/budget energie/, "Budget Energie", "Wonen"],
  [/vitens|evides|brabant water|oasen|dunea|waternet|\bwml\b|waterbedrijf/, "Waterbedrijf", "Wonen"],
  [/woonstichting|woningstichting|woonbedrijf|wooncorporatie|\bhuur\b|\bvve\b|hypotheek/, "", "Wonen"],
  [/gemeente|waterschap|belastingsamenwerking|\bbsgw\b|\bgbt\b|\bbghu\b/, "", "Wonen"],
  [/belastingdienst/, "Belastingdienst", "Wonen"],
  [/bol\.com|\bbol\b/, "bol", "Winkelen"],
  [/coolblue/, "Coolblue", "Winkelen"],
  [/zalando/, "Zalando", "Winkelen"],
  [/\baction\b/, "Action", "Winkelen"],
  [/\bhema\b/, "HEMA", "Winkelen"],
  [/\bikea\b/, "IKEA", "Winkelen"],
  [/kruidvat/, "Kruidvat", "Winkelen"],
  [/\betos\b/, "Etos", "Winkelen"],
  [/amazon/, "Amazon", "Winkelen"],
  [/primark/, "Primark", "Winkelen"],
  [/h ?& ?m\b|hennes/, "H&M", "Winkelen"],
  [/mediamarkt/, "MediaMarkt", "Winkelen"],
  [/decathlon/, "Decathlon", "Winkelen"],
  [/\bzara\b/, "Zara", "Winkelen"],
  [/uniqlo/, "Uniqlo", "Winkelen"],
  [/gamma|praxis|karwei|hornbach/, "Bouwmarkt", "Winkelen"],
  [/blokker|xenos|flying tiger|sostrene/, "", "Winkelen"],
  [/temu|shein|aliexpress/, "", "Winkelen"],
  [/vinted|marktplaats/, "", "Winkelen"],
  [/basic-?fit/, "Basic-Fit", "Sport & gezondheid"],
  [/trainmore|fit for free|anytime fitness|sportcity|sportschool|healthcity/, "Sportschool", "Sport & gezondheid"],
  [/apotheek|tandarts|fysio|huisarts|ziekenhuis|\bggd\b|mondzorg|orthodont/, "", "Sport & gezondheid"],
  [/booking\.com|airbnb|expedia|hotels?\b|hostel|camping/, "", "Reizen"],
  [/klm|transavia|ryanair|easyjet|vueling|lufthansa|wizz|corendon|\btui\b|sunweb|schiphol/, "", "Reizen"],
  [/flixbus|eurostar|db bahn|deutsche bahn|sncf|thalys/, "", "Reizen"],
  [/\bduo\b|dienst uitvoering onderwijs/, "DUO", "Studie"],
  [/fontys|hogeschool|universiteit|collegegeld|studielink/, "", "Studie"],
];
const providers =
  /^(stichting )?(adyen|mollie|buckaroo|ccv|pay\.?nl|paypal( europe)?|stripe|klarna|multisafepay|worldline|sumup|zettle|ingenico|icepay|payvision|global collect|curopayments|stichting derdengelden.*|.*derdengelden.*)\b/;

const cap = (s: string) =>
  s.toLowerCase().replace(/(^|[\s\-/&.(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
/** Naam opschonen: rechtsvormen, filiaal- en pasnummers, plaats na komma. */
export function cleanName(s: string) {
  const t = s
    .replace(/\s+/g, " ")
    .replace(/\b(b\.?v\.?|n\.?v\.?|v\.?o\.?f\.?|gmbh|ltd|inc|sarl|s\.?a\.?)\b\.?/gi, "")
    .replace(/,?\s*pas\s?\d+.*$/i, "")
    .replace(/\s+\d{2,}.*$/, "")
    .replace(/[\s,.*-]+$/, "")
    .trim();
  return /[a-z]/.test(t) ? t : cap(t);
}
function field(raw: string, key: string) {
  const m = raw.match(new RegExp(`/${key}/([^/]*)`, "i"));
  return m ? m[1].trim() : "";
}
export type Parsed = { title: string; category: string; kind: "card" | "cash" | "transfer" | "debit" | "ideal" | "other" };
/** Haal de herkenbare tegenpartij uit een (ABN AMRO-)omschrijving. */
export function parseDescription(raw: string, income = false): Parsed {
  const text = raw.replace(/\s+/g, " ").trim();
  const low = text.toLowerCase();
  let name = "", remi = "", kind: Parsed["kind"] = "other";
  if (/\/trtp\//i.test(text)) {
    const trtp = field(text, "TRTP").toLowerCase();
    kind = /incasso/.test(trtp) ? "debit" : /ideal/.test(trtp) ? "ideal" : "transfer";
    name = field(text, "NAME");
    remi = field(text, "REMI");
  } else if (/^(bea|gea|ecom|eCom)\b|betaalpas|apple pay|google pay/i.test(text)) {
    kind = /^gea\b/i.test(text) ? "cash" : "card";
    name = text.replace(/^(bea|gea|ecom),?\s*/i, "").replace(/^(betaalpas|apple pay|google pay)\s*/i, "").split(/,pas|\s{2,}|nr:/i)[0];
  } else {
    const n = text.match(/naam:\s*(.+?)(?=\s+(omschrijving|kenmerk|iban|bic|machtiging):|$)/i);
    const o = text.match(/omschrijving:\s*(.+?)(?=\s+(kenmerk|iban|bic):|$)/i);
    if (n) { name = n[1]; kind = /incasso|machtiging/i.test(text) ? "debit" : "transfer"; }
    if (o) remi = o[1];
  }
  if (!name) name = text.split(/\s[·|]\s/)[0];
  // "Winkel via Adyen" of provider zelf → achterliggende winkel uit naam of kenmerk.
  name = name.replace(/\s+via\s+.*$/i, "");
  if (providers.test(name.toLowerCase())) {
    const hit = known.find(([r, n]) => n && r.test(remi.toLowerCase()));
    name = hit ? hit[1] : remi.split(/\s{1,}\d|[,;]/)[0] || name;
  }
  const hay = `${name} ${remi} ${low}`.toLowerCase();
  const hit = known.find(([r]) => r.test(name.toLowerCase())) || known.find(([r]) => r.test(hay));
  const title = (hit?.[1] || cleanName(name) || "Transactie").slice(0, 80);
  let category: string;
  if (/tikkie|terugbetaling|restitutie|refund|retour|creditering|teruggave|terugstorting/.test(hay) && (income || /retour|refund|terugboeking/.test(hay)))
    category = "Terugbetaling";
  else if (/spaarrekening|eigen rekening|\bsparen\b|oranje spaar|naar spaar|van spaar|beleggen|degiro|meesman|bux\b|trading 212|revolut|bunq/.test(hay))
    category = "Overboeking";
  else if (income)
    category = /salaris|\bloon\b|nettoloon|werkgever|toeslag|stufi|studiefinanciering|\bduo\b|vakantiegeld|uitkering|\buwv\b|belastingdienst/.test(hay)
      ? "Inkomen"
      : kind === "transfer" ? "Overboeking" : "Inkomen";
  else if (hit) category = hit[2];
  else if (kind === "cash") category = "Overig";
  else if (/abn amro|bankkosten|basic package|kosten betaalrekening|rente/.test(hay)) category = "Overig";
  else category = "Te controleren";
  return { title, category, kind };
}
export const merchantKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, " ").trim();
/** Handmatige correcties per gebruiker: nieuwste bewuste categorie per tegenpartij. */
export function learned(rows: { title: string; category: string; date: string; type: string }[]) {
  const map = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date)))
    if (r.type !== "balance" && r.category !== "Te controleren") map.set(r.type + merchantKey(r.title), normCategory(r.category));
  return (title: string, type: string) => map.get(type + merchantKey(title));
}
type TxLike = { type: string; title: string; category: string; ref: string | null; raw?: string };
/** Weergavecategorie: oude namen omzetten; oude geïmporteerde 'Overig' opnieuw herkennen (zonder op te slaan). */
export const categoryOf = (t: TxLike) =>
  t.ref && t.category === "Overig" && t.type !== "balance"
    ? parseDescription(t.raw || t.title, t.type === "income").category
    : normCategory(t.category);
/** Korte, herkenbare naam; lange geïmporteerde omschrijvingen inkorten. */
export const titleOf = (t: TxLike) =>
  t.ref && t.title.length > 28 && t.type !== "balance" ? parseDescription(t.title, t.type === "income").title : t.title;
