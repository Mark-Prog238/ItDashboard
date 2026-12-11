import type { Locale } from "./config";
import en from "./dictionaries/en";
import sl, { type Dictionary } from "./dictionaries/sl";

type Join<K, P> = K extends string
  ? P extends string
    ? `${K}.${P}`
    : never
  : never;

type Leaves<T> = {
  [K in keyof T]: T[K] extends string
    ? K
    : T[K] extends Record<string, unknown>
      ? Join<K, Leaves<T[K]>>
      : never;
}[keyof T];

export type TranslationKey = Leaves<Dictionary>;
export type TranslationParams = Record<string, string | number>;
export type Translator = (
  key: TranslationKey,
  params?: TranslationParams
) => string;

const DICTIONARIES: Record<Locale, Dictionary> = {
  sl,
  en,
};

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES.sl;
}

function lookupPath(obj: Record<string, unknown>, path: string): string | null {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (!current || typeof current !== "object" || !(part in current)) {
      return null;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : null;
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dict = getDictionary(locale);
  let template =
    lookupPath(dict as unknown as Record<string, unknown>, key) ??
    lookupPath(sl as unknown as Record<string, unknown>, key) ??
    key;

  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      template = template.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }
  return template;
}

export function createTranslator(locale: Locale): Translator {
  return (key, params) => translate(locale, key, params);
}

/**
 * Legacy English titles that might be stored in PostgreSQL `user_navbar_config`
 * or `default-nav.ts` / `nav-catalog.ts` from before i18n was introduced.
 */
const LEGACY_NAV_TITLES: Record<string, string[]> = {
  // Categories
  overview: ["Overview", "Pregled"],
  "mobile-pos": ["Mobile POS"],
  infrastructure: ["Infrastructure", "Infrastruktura"],
  operations: ["Operations", "Operacije"],
  "security-status": ["Security & Status", "Varnost in storitve"],
  administration: ["Administration", "Administracija"],
  "it-tools": ["IT Tools", "IT orodja"],
  // Items
  dashboard: ["Dashboard", "Nadzorna plošča"],
  "pos-overview": ["Overview", "Pregled"],
  "pos-units": ["POS Units", "POS enote"],
  "pos-operators": ["POS Operators", "POS operaterji"],
  "infra-overview": ["Overview", "Pregled"],
  "hyperv-inventory": ["Hyper-V Inventory", "Hyper-V inventar"],
  primopredaja: ["Primopredaja", "Equipment Handover", "Primopredaja opreme"],
  "security-overview": ["Security Overview", "Varnostni pregled"],
  "security-advisories": ["Security Advisories", "Varnostna obvestila"],
  "services-status": ["Service Status", "Stanje storitev"],
  "admin-overview": ["Overview", "Pregled"],
  "admin-servers": ["Hyper-V Servers", "Hyper-V strežniki"],
  "admin-logs": ["Audit Logs", "Revizijski dnevniki"],
  "navbar-settings": ["Navbar Settings", "Settings", "Nastavitve", "Nastavitve menija"],
  pfsense: ["pfSense", "pfSense Firewall", "pfSense požarni zid"],
  "endpoint-central": ["Endpoint Central"],
  zabbix: ["Zabbix"],
  n8n: ["n8n", "n8n Automation", "n8n avtomatizacija"],
};

export function resolveNavLabel(
  id: string,
  storedTitle: string,
  locale: Locale
): string {
  const dict = getDictionary(locale);
  const categoryLabel = (dict.nav.categories as Record<string, string>)[id];
  const itemLabel = (dict.nav.items as Record<string, string>)[id];
  const targetLabel = categoryLabel ?? itemLabel;
  if (!targetLabel) return storedTitle;

  const trimmed = storedTitle.trim();
  const knownDefaults = LEGACY_NAV_TITLES[id] ?? [];
  const slCat = (sl.nav.categories as Record<string, string>)[id];
  const enCat = (en.nav.categories as Record<string, string>)[id];
  const slItem = (sl.nav.items as Record<string, string>)[id];
  const enItem = (en.nav.items as Record<string, string>)[id];

  const allDefaults = new Set(
    [...knownDefaults, slCat, enCat, slItem, enItem]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase())
  );

  if (!trimmed || allDefaults.has(trimmed.toLowerCase())) {
    return targetLabel;
  }

  return storedTitle;
}

export function resolveNavDescription(
  id: string,
  fallbackDescription: string,
  locale: Locale
): string {
  const dict = getDictionary(locale);
  return (
    (dict.nav.descriptions as Record<string, string>)[id] ?? fallbackDescription
  );
}
