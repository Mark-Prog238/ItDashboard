import { cache } from "react";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, parseLocale, type Locale } from "./config";
import { createTranslator, type Translator } from "./translate";

export const getServerLocale = cache(async (): Promise<Locale> => {
  try {
    const cookieStore = await cookies();
    return parseLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  } catch {
    return DEFAULT_LOCALE;
  }
});

export const getServerT = cache(async (): Promise<Translator> => {
  const locale = await getServerLocale();
  return createTranslator(locale);
});
