export type Locale = "sl" | "en";

export const DEFAULT_LOCALE: Locale = "sl";
export const LOCALE_COOKIE = "bp_locale";
export const SUPPORTED_LOCALES: readonly Locale[] = ["sl", "en"];

export function parseLocale(value?: string | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const normalized = value.trim().toLowerCase();
  return normalized === "en" ? "en" : "sl";
}

export function getIntlLocale(locale: Locale): string {
  return locale === "en" ? "en-GB" : "sl-SI";
}

export function parseLocaleFromCookieHeader(
  cookieHeader?: string | null
): Locale {
  if (!cookieHeader) return DEFAULT_LOCALE;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name === LOCALE_COOKIE) {
      const rawValue = part.slice(eqIndex + 1).trim();
      try {
        return parseLocale(decodeURIComponent(rawValue));
      } catch {
        return parseLocale(rawValue);
      }
    }
  }
  return DEFAULT_LOCALE;
}

/**
 * Slovenian 4-form pluralization helper.
 * forms: [one (1, 101...), two (2, 102...), few (3-4, 103-104...), many (0, 5+...)]
 */
export function pluralSl(
  n: number,
  forms: readonly [string, string, string, string]
): string {
  const abs = Math.abs(Math.trunc(n));
  const mod100 = abs % 100;
  if (mod100 === 1) return forms[0];
  if (mod100 === 2) return forms[1];
  if (mod100 === 3 || mod100 === 4) return forms[2];
  return forms[3];
}
