import { COUNTRIES, FIELDS, INTENT_KEYWORDS, MONTHS, PROGRAM_DESTINATIONS, SEASONS, type CountryEntry, type GoalIntent } from "./lexicon.ts";

export type TokenRole = "origin" | "destination" | "location" | "intent" | "field" | "date" | "money" | "funding" | "level";

export interface ParsedToken {
  start: number;
  end: number;
  text: string;
  role: TokenRole;
  value: string;
}

export interface ParsedGoal {
  raw: string;
  origin?: { code: string; name: string };
  destination?: { code: string; name: string };
  /** where the person is right now (e.g. "student in London"), used for local disputes */
  location?: { code: string; name: string; city?: string };
  intents: GoalIntent[];
  level?: "bachelor" | "master" | "phd";
  currentLevel?: "undergrad" | "graduate" | "professional";
  field?: string;
  funding?: "full" | "partial";
  targetDate?: string;
  money?: { amount: number; currency: string };
  tokens: ParsedToken[];
  confidence: number;
}

const ARROW = /\s*(?:->|→|=>|➜|⟶|—>|–>|\bto get\b|\bwants?\b|\bwant to\b|\bi want\b|\bneed\b)\s*/i;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface CountryHit {
  country: CountryEntry;
  start: number;
  end: number;
  kind: "name" | "demonym" | "city";
  city?: string;
}

/* Precompiled once: one alternation regex for every country phrase, longest first. */
const PHRASES = new Map<string, { country: CountryEntry; kind: CountryHit["kind"] }>();
for (const c of COUNTRIES) {
  for (const n of c.names) if (n !== "us" && n !== "u.s.") PHRASES.set(n, { country: c, kind: "name" });
  for (const d of c.demonyms) PHRASES.set(d, { country: c, kind: "demonym" });
  for (const city of c.cities ?? []) if (!PHRASES.has(city)) PHRASES.set(city, { country: c, kind: "city" });
}
const COUNTRY_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${[...PHRASES.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);
const US = COUNTRIES.find((c) => c.code === "US")!;

function countryHits(text: string): CountryHit[] {
  const hits: CountryHit[] = [];
  for (const m of text.matchAll(COUNTRY_RE)) {
    const e = PHRASES.get(m[1]!.toLowerCase());
    if (!e) continue;
    hits.push({ country: e.country, start: m.index!, end: m.index! + m[0].length, kind: e.kind, city: e.kind === "city" ? m[1]!.toLowerCase() : undefined });
  }
  // "us" is too ambiguous in lower case ("help us"): only upper-case US / USA / U.S. count
  for (const m of text.matchAll(/\b(U\.S\.|US|USA)\b/g)) hits.push({ country: US, start: m.index!, end: m.index! + m[0].length, kind: "name" });
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: CountryHit[] = [];
  for (const h of hits) if (!kept.some((k) => h.start < k.end && h.end > k.start)) kept.push(h);
  return kept;
}

const INTENT_MAP = new Map(INTENT_KEYWORDS.map(([k, v]) => [k, v]));
const INTENT_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${[...INTENT_MAP.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);
const FIELD_RES = FIELDS.map((f) => ({
  label: f.label,
  re: new RegExp(`(?<![\\p{L}\\p{N}])(${[...f.patterns].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`, "iu"),
}));

const DESTINATION_CUES = /\b(?:in|to|into|at|for)\s*$/i;
const ORIGIN_CUES = /\b(?:from|citizen of|national of)\s*$/i;
const LOCATION_CUES = /\b(?:in|at|living in|based in|i'm in|i am in)\s*$/i;

function iso(y: number, m: number, d: number) {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseDate(text: string, today: string): { iso: string; start: number; end: number } | null {
  const [ty, tm] = today.split("-").map(Number) as [number, number, number];
  // ISO
  let m = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (m) return { iso: `${m[1]}-${m[2]}-${m[3]}`, start: m.index, end: m.index + m[0].length };
  // "Oct 1, 2027" / "1 Oct 2027" / "October 2027" / "Oct 2027"
  const monthNames = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
  m = new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`, "i").exec(text);
  if (m) return { iso: iso(Number(m[3]), MONTHS[m[1]!.toLowerCase()]!, Number(m[2])), start: m.index, end: m.index + m[0].length };
  m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\.?,?\\s+(20\\d{2})\\b`, "i").exec(text);
  if (m) return { iso: iso(Number(m[3]), MONTHS[m[2]!.toLowerCase()]!, Number(m[1])), start: m.index, end: m.index + m[0].length };
  m = new RegExp(`\\b(${monthNames})\\.?\\s+(20\\d{2})\\b`, "i").exec(text);
  if (m) return { iso: iso(Number(m[2]), MONTHS[m[1]!.toLowerCase()]!, 1), start: m.index, end: m.index + m[0].length };
  // seasons: "fall 2027", "winter semester 2027", "next fall"
  const seasonNames = Object.keys(SEASONS).sort((a, b) => b.length - a.length).join("|");
  m = new RegExp(`\\b(${seasonNames})\\s+(20\\d{2})\\b`, "i").exec(text);
  if (m) {
    const [mo, d] = SEASONS[m[1]!.toLowerCase()]!;
    return { iso: iso(Number(m[2]), mo, d), start: m.index, end: m.index + m[0].length };
  }
  m = new RegExp(`\\bnext\\s+(${seasonNames})\\b`, "i").exec(text);
  if (m) {
    const [mo, d] = SEASONS[m[1]!.toLowerCase()]!;
    const y = mo > tm ? ty : ty + 1;
    return { iso: iso(y, mo, d), start: m.index, end: m.index + m[0].length };
  }
  m = /\bin\s+(\d{1,2})\s+months?\b/i.exec(text);
  if (m) {
    const total = tm + Number(m[1]);
    return { iso: iso(ty + Math.floor((total - 1) / 12), ((total - 1) % 12) + 1, 1), start: m.index, end: m.index + m[0].length };
  }
  // bare year after "start"/"by"/"in": "start 2027" -> Oct 1 (academic default)
  m = /\b(?:start(?:ing)?|by|in|for)\s+(20\d{2})\b/i.exec(text);
  if (m) return { iso: iso(Number(m[1]), 10, 1), start: m.index, end: m.index + m[0].length };
  return null;
}

const MONEY_RE = /(?<cur1>£|€|\$|GBP|EUR|USD|PKR|Rs\.?|INR|₹)\s?(?<num1>\d{1,3}(?:[,.\s]\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)|(?<num2>\d{1,3}(?:[,.]\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s?(?<cur2>GBP|EUR|USD|PKR|INR|pounds?|euros?|dollars?|rupees?)\b/i;

function currencyCode(tok: string): string {
  const t = tok.toLowerCase().replace(".", "");
  if (t === "£" || t === "gbp" || t.startsWith("pound")) return "GBP";
  if (t === "€" || t === "eur" || t.startsWith("euro")) return "EUR";
  if (t === "$" || t === "usd" || t.startsWith("dollar")) return "USD";
  if (t === "inr" || t === "₹") return "INR";
  return "PKR";
}

export function parseGoal(raw: string, today: string): ParsedGoal {
  const text = raw.trim().replace(/[\u2018\u2019\u02bc]/g, "'");
  const tokens: ParsedToken[] = [];
  const add = (start: number, end: number, role: TokenRole, value: string) => {
    if (tokens.some((t) => start < t.end && end > t.start)) return;
    tokens.push({ start, end, text: text.slice(start, end), role, value });
  };

  // Split "who/where I am" (left) from "what I want" (right) on the first arrow-like separator.
  const arrow = ARROW.exec(text);
  const splitAt = arrow ? arrow.index : -1;

  const goal: ParsedGoal = { raw: text, intents: [], tokens, confidence: 0 };

  for (const h of countryHits(text)) {
    const before = text.slice(Math.max(0, h.start - 24), h.start);
    const onLeft = splitAt >= 0 ? h.start < splitAt : false;
    const entry = { code: h.country.code, name: h.country.name };
    let role: TokenRole;
    if (h.kind === "demonym" && !DESTINATION_CUES.test(before)) role = "origin";
    else if (ORIGIN_CUES.test(before)) role = "origin";
    else if (splitAt >= 0 && onLeft) role = h.kind === "city" || LOCATION_CUES.test(before) ? "location" : "origin";
    else if (DESTINATION_CUES.test(before) || (splitAt >= 0 && !onLeft)) role = "destination";
    else role = goal.destination ? "origin" : "destination";

    if (role === "origin" && !goal.origin) goal.origin = entry;
    else if (role === "destination" && !goal.destination) goal.destination = entry;
    else if (role === "location" && !goal.location) goal.location = { ...entry, city: h.city ? h.country.cities?.find((c) => c === h.city) : undefined };
    else continue;
    add(h.start, h.end, role, h.country.code);
  }
  // A named programme ("Chevening", "DAAD") implies its destination when no country is named.
  if (!goal.destination) {
    const prog = Object.keys(PROGRAM_DESTINATIONS)
      .sort((a, b) => b.length - a.length)
      .find((k) => new RegExp(`(?<![\\p{L}])${k}(?![\\p{L}])`, "iu").test(text));
    if (prog) goal.destination = PROGRAM_DESTINATIONS[prog]!;
  }
  // A person "in London" who wants a local outcome (deposit, contract) stays in that country.
  if (goal.location && !goal.destination) goal.destination = { code: goal.location.code, name: goal.location.name };
  if (goal.location && !goal.origin) goal.origin = { code: goal.location.code, name: goal.location.name };

  const intents = new Set<GoalIntent>();
  for (const m of text.matchAll(INTENT_RE)) {
    const kw = m[1]!.toLowerCase();
    const its = INTENT_MAP.get(kw);
    if (!its) continue;
    const startAt = m.index!;
    const endAt = startAt + m[0].length;
    if (tokens.some((t) => startAt < t.end && endAt > t.start)) continue;
    its.forEach((i) => intents.add(i));
    add(startAt, endAt, kw === "fully funded" || kw === "funded" ? "funding" : "intent", its.join(","));
  }
  const lower = text.toLowerCase();
  // "my flight ... was delayed / cancelled / overbooked" is a passenger-rights claim
  if (/\bflights?\b/.test(lower) && /\b(delay(ed)?|cancel+ed|cancellation|overbook(ed)?|bumped)\b/.test(lower)) intents.add("flight_claim");
  if (/\bfully[- ]funded\b|\bfull scholarship\b/.test(lower)) goal.funding = "full";
  else if (/\bpartial(ly)? funded\b|\bpartial scholarship\b/.test(lower)) goal.funding = "partial";

  if (intents.has("phd")) goal.level = "phd";
  else if (intents.has("masters")) goal.level = "master";
  const left = splitAt >= 0 ? lower.slice(0, splitAt) : lower;
  if (/\bundergrad(uate)?\b|\bbachelor'?s? student\b|\bfinal[- ]year\b/.test(left)) goal.currentLevel = "undergrad";
  else if (/\bgraduate\b|\bgrad\b/.test(left)) goal.currentLevel = "graduate";
  else if (/\bdeveloper\b|\bengineer\b|\bdesigner\b|\bprofessional\b|\bfreelancer\b/.test(left)) goal.currentLevel = "professional";

  // Staying on after a course: the person is already at the destination, so the corridor rules below do not apply.
  const postStudy = intents.has("post_study");
  // A degree abroad implies documents + visa when origin and destination differ.
  if (!postStudy && (intents.has("masters") || intents.has("phd") || intents.has("study_abroad")) && goal.origin && goal.destination && goal.origin.code !== goal.destination.code) {
    intents.add("study_abroad");
    intents.add("visa");
    intents.add("documents");
  }
  // Working abroad also needs documents and a visa.
  if (!postStudy && intents.has("work") && goal.origin && goal.destination && goal.origin.code !== goal.destination.code) {
    intents.add("visa");
    intents.add("documents");
  }
  goal.intents = [...intents];

  for (const f of FIELD_RES) {
    const m = f.re.exec(text);
    if (!m) continue;
    const hs = m.index;
    const he = hs + m[0].length;
    if (tokens.some((t) => hs < t.end && he > t.start)) continue;
    goal.field = f.label;
    add(hs, he, "field", f.label);
    break;
  }

  const d = parseDate(text, today);
  if (d) {
    goal.targetDate = d.iso;
    add(d.start, d.end, "date", d.iso);
  }

  const mm = MONEY_RE.exec(text);
  if (mm?.groups) {
    const num = (mm.groups.num1 ?? mm.groups.num2 ?? "0").replace(/[,\s]/g, "");
    goal.money = { amount: Number(num), currency: currencyCode(mm.groups.cur1 ?? mm.groups.cur2 ?? "") };
    add(mm.index, mm.index + mm[0].length, "money", `${goal.money.amount} ${goal.money.currency}`);
  }

  tokens.sort((a, b) => a.start - b.start);
  const signals = [goal.origin, goal.destination, goal.intents.length ? 1 : 0, goal.targetDate, goal.field].filter(Boolean).length;
  goal.confidence = Math.min(1, signals / 4);
  return goal;
}
