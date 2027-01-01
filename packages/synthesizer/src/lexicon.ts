/** Deterministic lexicons for the goal parser. Lower-case keys; matched on word boundaries. */

export interface CountryEntry {
  code: string;
  name: string;
  names: string[];
  demonyms: string[];
  cities?: string[];
  eu?: boolean;
}

export const COUNTRIES: CountryEntry[] = [
  { code: "PK", name: "Pakistan", names: ["pakistan"], demonyms: ["pakistani", "pakistanis"], cities: ["karachi", "lahore", "islamabad", "rawalpindi", "faisalabad", "peshawar", "multan", "quetta"] },
  { code: "IN", name: "India", names: ["india"], demonyms: ["indian", "indians"], cities: ["delhi", "new delhi", "mumbai", "bangalore", "bengaluru", "hyderabad", "chennai", "kolkata", "pune"] },
  { code: "BD", name: "Bangladesh", names: ["bangladesh"], demonyms: ["bangladeshi"], cities: ["dhaka", "chittagong"] },
  { code: "NP", name: "Nepal", names: ["nepal"], demonyms: ["nepali", "nepalese"], cities: ["kathmandu"] },
  { code: "LK", name: "Sri Lanka", names: ["sri lanka"], demonyms: ["sri lankan"], cities: ["colombo"] },
  { code: "AF", name: "Afghanistan", names: ["afghanistan"], demonyms: ["afghan"], cities: ["kabul"] },
  { code: "IR", name: "Iran", names: ["iran"], demonyms: ["iranian"], cities: ["tehran"] },
  { code: "TR", name: "Türkiye", names: ["turkey", "türkiye", "turkiye"], demonyms: ["turkish"], cities: ["istanbul", "ankara", "izmir"] },
  { code: "EG", name: "Egypt", names: ["egypt"], demonyms: ["egyptian"], cities: ["cairo", "alexandria"] },
  { code: "NG", name: "Nigeria", names: ["nigeria"], demonyms: ["nigerian"], cities: ["lagos", "abuja"] },
  { code: "KE", name: "Kenya", names: ["kenya"], demonyms: ["kenyan"], cities: ["nairobi"] },
  { code: "GH", name: "Ghana", names: ["ghana"], demonyms: ["ghanaian"], cities: ["accra"] },
  { code: "ET", name: "Ethiopia", names: ["ethiopia"], demonyms: ["ethiopian"], cities: ["addis ababa"] },
  { code: "MA", name: "Morocco", names: ["morocco"], demonyms: ["moroccan"], cities: ["casablanca", "rabat"] },
  { code: "SA", name: "Saudi Arabia", names: ["saudi arabia", "ksa"], demonyms: ["saudi"], cities: ["riyadh", "jeddah"] },
  { code: "AE", name: "United Arab Emirates", names: ["uae", "united arab emirates", "emirates"], demonyms: ["emirati"], cities: ["dubai", "abu dhabi", "sharjah"] },
  { code: "QA", name: "Qatar", names: ["qatar"], demonyms: ["qatari"], cities: ["doha"] },
  { code: "JO", name: "Jordan", names: ["jordan"], demonyms: ["jordanian"], cities: ["amman"] },
  { code: "CN", name: "China", names: ["china", "prc"], demonyms: ["chinese"], cities: ["beijing", "shanghai", "shenzhen", "guangzhou"] },
  { code: "JP", name: "Japan", names: ["japan"], demonyms: ["japanese"], cities: ["tokyo", "osaka", "kyoto"] },
  { code: "KR", name: "South Korea", names: ["south korea", "korea"], demonyms: ["korean", "south korean"], cities: ["seoul", "busan"] },
  { code: "ID", name: "Indonesia", names: ["indonesia"], demonyms: ["indonesian"], cities: ["jakarta"] },
  { code: "MY", name: "Malaysia", names: ["malaysia"], demonyms: ["malaysian"], cities: ["kuala lumpur"] },
  { code: "PH", name: "Philippines", names: ["philippines"], demonyms: ["filipino", "filipina"], cities: ["manila"] },
  { code: "VN", name: "Vietnam", names: ["vietnam", "viet nam"], demonyms: ["vietnamese"], cities: ["hanoi", "ho chi minh city"] },
  { code: "BR", name: "Brazil", names: ["brazil", "brasil"], demonyms: ["brazilian"], cities: ["são paulo", "sao paulo", "rio de janeiro"] },
  { code: "MX", name: "Mexico", names: ["mexico", "méxico"], demonyms: ["mexican"], cities: ["mexico city"] },
  { code: "CO", name: "Colombia", names: ["colombia"], demonyms: ["colombian"], cities: ["bogota", "bogotá"] },
  { code: "AR", name: "Argentina", names: ["argentina"], demonyms: ["argentinian", "argentine"], cities: ["buenos aires"] },
  { code: "US", name: "United States", names: ["united states", "usa", "u.s.", "us", "america", "the states"], demonyms: ["american"], cities: ["new york", "boston", "san francisco", "los angeles", "chicago", "seattle"] },
  { code: "CA", name: "Canada", names: ["canada"], demonyms: ["canadian"], cities: ["toronto", "vancouver", "montreal", "ottawa"] },
  { code: "GB", name: "United Kingdom", names: ["uk", "united kingdom", "britain", "great britain", "england", "wales"], demonyms: ["british", "english", "welsh"], cities: ["london", "manchester", "birmingham", "leeds", "bristol", "liverpool", "sheffield", "nottingham", "cardiff", "oxford", "cambridge", "brighton", "newcastle"] },
  { code: "IE", name: "Ireland", names: ["ireland"], demonyms: ["irish"], cities: ["dublin"], eu: true },
  { code: "DE", name: "Germany", names: ["germany", "deutschland"], demonyms: ["german"], cities: ["berlin", "munich", "münchen", "hamburg", "frankfurt", "cologne", "köln", "stuttgart", "aachen", "dresden", "heidelberg", "leipzig"], eu: true },
  { code: "FR", name: "France", names: ["france"], demonyms: ["french"], cities: ["paris", "lyon", "toulouse", "marseille"], eu: true },
  { code: "IT", name: "Italy", names: ["italy", "italia"], demonyms: ["italian"], cities: ["rome", "milan", "turin", "bologna"], eu: true },
  { code: "ES", name: "Spain", names: ["spain", "españa"], demonyms: ["spanish"], cities: ["madrid", "barcelona", "valencia"], eu: true },
  { code: "PT", name: "Portugal", names: ["portugal"], demonyms: ["portuguese"], cities: ["lisbon", "porto"], eu: true },
  { code: "NL", name: "Netherlands", names: ["netherlands", "holland", "the netherlands"], demonyms: ["dutch"], cities: ["amsterdam", "rotterdam", "delft", "utrecht", "eindhoven"], eu: true },
  { code: "BE", name: "Belgium", names: ["belgium"], demonyms: ["belgian"], cities: ["brussels", "leuven", "ghent"], eu: true },
  { code: "AT", name: "Austria", names: ["austria"], demonyms: ["austrian"], cities: ["vienna", "graz"], eu: true },
  { code: "CH", name: "Switzerland", names: ["switzerland"], demonyms: ["swiss"], cities: ["zurich", "zürich", "geneva", "lausanne", "bern"] },
  { code: "SE", name: "Sweden", names: ["sweden"], demonyms: ["swedish"], cities: ["stockholm", "lund", "uppsala"], eu: true },
  { code: "FI", name: "Finland", names: ["finland"], demonyms: ["finnish"], cities: ["helsinki"], eu: true },
  { code: "DK", name: "Denmark", names: ["denmark"], demonyms: ["danish"], cities: ["copenhagen"], eu: true },
  { code: "NO", name: "Norway", names: ["norway"], demonyms: ["norwegian"], cities: ["oslo"] },
  { code: "PL", name: "Poland", names: ["poland"], demonyms: ["polish"], cities: ["warsaw", "krakow", "kraków"], eu: true },
  { code: "CZ", name: "Czechia", names: ["czechia", "czech republic"], demonyms: ["czech"], cities: ["prague", "brno"], eu: true },
  { code: "HU", name: "Hungary", names: ["hungary"], demonyms: ["hungarian"], cities: ["budapest"], eu: true },
  { code: "GR", name: "Greece", names: ["greece"], demonyms: ["greek"], cities: ["athens"], eu: true },
  { code: "AU", name: "Australia", names: ["australia"], demonyms: ["australian"], cities: ["sydney", "melbourne", "brisbane", "perth", "adelaide"] },
  { code: "NZ", name: "New Zealand", names: ["new zealand"], demonyms: ["new zealander", "kiwi"], cities: ["auckland", "wellington"] },
];

export const EU_CODES = new Set(COUNTRIES.filter((c) => c.eu).map((c) => c.code));

export const FIELDS: { label: string; patterns: string[] }[] = [
  { label: "Computer Science", patterns: ["cs", "computer science", "comp sci", "computing", "software engineering", "software"] },
  { label: "Data Science / AI", patterns: ["data science", "ai", "artificial intelligence", "machine learning", "ml"] },
  { label: "Electrical Engineering", patterns: ["electrical engineering", "ee", "electronics"] },
  { label: "Mechanical Engineering", patterns: ["mechanical engineering", "mechanical"] },
  { label: "Civil Engineering", patterns: ["civil engineering"] },
  { label: "Engineering", patterns: ["engineering", "engineer"] },
  { label: "Business / MBA", patterns: ["mba", "business", "management", "finance", "economics"] },
  { label: "Medicine", patterns: ["medicine", "mbbs", "medical", "doctor"] },
  { label: "Nursing", patterns: ["nursing", "nurse"] },
  { label: "Public Health", patterns: ["public health"] },
  { label: "Law", patterns: ["law", "llm", "legal studies"] },
  { label: "Physics", patterns: ["physics"] },
  { label: "Mathematics", patterns: ["mathematics", "maths", "math"] },
  { label: "Biology", patterns: ["biology", "biotech", "biotechnology"] },
  { label: "Environmental Science", patterns: ["environmental", "climate", "sustainability"] },
];

export type GoalIntent =
  | "masters"
  | "phd"
  | "bachelor"
  | "scholarship"
  | "study_abroad"
  | "visa"
  | "documents"
  | "deposit_dispute"
  | "contract_audit"
  | "lease_audit"
  | "job_offer_audit"
  | "bond_audit"
  | "insurance_appeal"
  | "medical_bill"
  | "flight_claim"
  | "work"
  /** staying on after a course (Graduate visa, OPT, PGWP): a work goal even when the sentence mentions the degree */
  | "post_study";

/** keyword -> intents (phrases are matched as whole words, longest first) */
export const INTENT_KEYWORDS: [string, GoalIntent[]][] = [
  ["fully funded", ["scholarship"]],
  ["chevening", ["scholarship", "masters", "study_abroad"]],
  ["erasmus mundus", ["scholarship", "masters", "study_abroad"]],
  ["daad", ["scholarship", "study_abroad"]],
  ["fulbright", ["scholarship", "study_abroad"]],
  ["mext", ["scholarship", "study_abroad"]],
  ["monbukagakusho", ["scholarship", "study_abroad"]],
  ["full scholarship", ["scholarship"]],
  ["scholarship", ["scholarship"]],
  ["scholarships", ["scholarship"]],
  ["funded", ["scholarship"]],
  ["stipend", ["scholarship"]],
  ["master's", ["masters", "study_abroad"]],
  ["masters", ["masters", "study_abroad"]],
  ["master", ["masters", "study_abroad"]],
  ["msc", ["masters", "study_abroad"]],
  ["m.sc", ["masters", "study_abroad"]],
  ["ms", ["masters", "study_abroad"]],
  ["mba", ["masters", "study_abroad"]],
  ["postgrad", ["masters", "study_abroad"]],
  ["postgraduate", ["masters", "study_abroad"]],
  ["grad school", ["masters", "study_abroad"]],
  ["phd", ["phd", "study_abroad"]],
  ["doctorate", ["phd", "study_abroad"]],
  ["doctoral", ["phd", "study_abroad"]],
  ["study", ["study_abroad"]],
  ["studies", ["study_abroad"]],
  ["university", ["study_abroad"]],
  ["admission", ["study_abroad"]],
  ["student visa", ["visa", "study_abroad"]],
  ["study visa", ["visa", "study_abroad"]],
  ["visa", ["visa"]],
  ["residence permit", ["visa"]],
  ["move to", ["visa"]],
  ["relocate", ["visa"]],
  ["attestation", ["documents"]],
  ["attest", ["documents"]],
  ["attested", ["documents"]],
  ["attestations", ["documents"]],
  ["apostille", ["documents"]],
  ["legalization", ["documents"]],
  ["legalisation", ["documents"]],
  ["certified copies", ["documents"]],
  ["degree verification", ["documents"]],
  ["deposit", ["deposit_dispute"]],
  ["landlord", ["deposit_dispute"]],
  ["tenancy", ["deposit_dispute"]],
  ["letting agent", ["deposit_dispute"]],
  ["freelance contract", ["contract_audit"]],
  ["freelance", ["contract_audit"]],
  ["contractor", ["contract_audit"]],
  ["contract", ["contract_audit"]],
  ["msa", ["contract_audit"]],
  ["sow", ["contract_audit"]],
  ["nda", ["contract_audit"]],
  ["lease", ["lease_audit"]],
  ["rental agreement", ["lease_audit"]],
  ["job offer", ["job_offer_audit"]],
  ["offer letter", ["job_offer_audit"]],
  ["equity", ["job_offer_audit"]],
  ["stock options", ["job_offer_audit"]],
  ["non-compete", ["job_offer_audit"]],
  ["bond", ["bond_audit"]],
  ["return of service", ["bond_audit"]],
  ["service agreement", ["bond_audit"]],
  ["insurance denial", ["insurance_appeal"]],
  ["claim denied", ["insurance_appeal"]],
  ["denied claim", ["insurance_appeal"]],
  ["medical bill", ["medical_bill"]],
  ["denied boarding", ["flight_claim"]],
  ["eu261", ["flight_claim"]],
  ["air passenger rights", ["flight_claim"]],
  ["missed connection", ["flight_claim"]],
  ["hospital bill", ["medical_bill"]],
  ["graduate visa", ["work", "visa", "post_study"]],
  ["optional practical training", ["work", "post_study"]],
  ["post-completion opt", ["work", "post_study"]],
  ["stem opt", ["work", "post_study"]],
  ["opt extension", ["work", "post_study"]],
  ["apply for opt", ["work", "post_study"]],
  ["on opt", ["work", "post_study"]],
  ["pgwp", ["work", "visa", "post_study"]],
  ["post-graduation", ["work", "post_study"]],
  ["post graduation", ["work", "post_study"]],
  ["graduate route", ["work", "visa", "post_study"]],
  ["post-study", ["work", "post_study"]],
  ["post study", ["work", "post_study"]],
  ["after graduation", ["post_study"]],
  ["after graduating", ["post_study"]],
  ["stay and work", ["work", "post_study"]],
  ["work visa", ["work", "visa"]],
  ["blue card", ["work", "visa"]],
  ["blaue karte", ["work", "visa"]],
  ["skilled worker", ["work", "visa"]],
  ["employment visa", ["work", "visa"]],
  ["employment contract", ["work"]],
  ["job offer in", ["work", "job_offer_audit"]],
  ["opportunity card", ["work", "visa"]],
  ["chancenkarte", ["work", "visa"]],
  ["job seeker", ["work", "visa"]],
  ["jobseeker", ["work", "visa"]],
  ["find a job", ["work"]],
  ["work in", ["work"]],
  ["job", ["work"]],
];

/** Named programmes imply a destination when the sentence does not name a country. */
export const PROGRAM_DESTINATIONS: Record<string, { code: string; name: string }> = {
  chevening: { code: "GB", name: "United Kingdom" },
  "commonwealth scholarship": { code: "GB", name: "United Kingdom" },
  "gates cambridge": { code: "GB", name: "United Kingdom" },
  rhodes: { code: "GB", name: "United Kingdom" },
  daad: { code: "DE", name: "Germany" },
  "erasmus mundus": { code: "EU", name: "Europe (EU)" },
  erasmus: { code: "EU", name: "Europe (EU)" },
  fulbright: { code: "US", name: "United States" },
  mext: { code: "JP", name: "Japan" },
  "global korea scholarship": { code: "KR", name: "South Korea" },
  gks: { code: "KR", name: "South Korea" },
  "stipendium hungaricum": { code: "HU", name: "Hungary" },
  "turkiye burslari": { code: "TR", name: "Türkiye" },
  "türkiye bursları": { code: "TR", name: "Türkiye" },
  eiffel: { code: "FR", name: "France" },
};

export const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

export const SEASONS: Record<string, [number, number]> = {
  fall: [10, 1], autumn: [10, 1], "winter semester": [10, 1], ws: [10, 1], wintersemester: [10, 1],
  spring: [4, 1], "summer semester": [4, 1], ss: [4, 1], sommersemester: [4, 1], summer: [7, 1], winter: [1, 15],
};
