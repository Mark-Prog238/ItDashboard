"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  getIntlLocale,
  parseLocale,
  parseLocaleFromCookieHeader,
  type Locale,
} from "./config";
import { setLocaleAction } from "./actions";
import {
  createTranslator,
  translate,
  type TranslationKey,
  type TranslationParams,
  type Translator,
} from "./translate";

interface LocaleContextValue {
  locale: Locale;
  intlLocale: string;
  isUpdating: boolean;
  setLocale: (next: Locale) => Promise<void>;
  syncFromServer: (serverLocale: Locale) => void;
  t: Translator;
}

const defaultTranslator = createTranslator(DEFAULT_LOCALE);

const LocaleContext = React.createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  intlLocale: getIntlLocale(DEFAULT_LOCALE),
  isUpdating: false,
  setLocale: async () => {},
  syncFromServer: () => {},
  t: defaultTranslator,
});

const localeListeners = new Set<() => void>();

function subscribeLocale(listener: () => void) {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

function readClientLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  if (!document.cookie.includes(`${LOCALE_COOKIE}=`)) return null;
  return parseLocaleFromCookieHeader(document.cookie);
}

export function LocaleProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const router = useRouter();
  const [overrideLocale, setOverrideLocale] = React.useState<Locale | null>(
    null
  );
  const cookieLocale = React.useSyncExternalStore(
    subscribeLocale,
    readClientLocaleCookie,
    () => null
  );
  const locale: Locale = overrideLocale ?? cookieLocale ?? initialLocale;
  const [isUpdating, startTransition] = React.useTransition();

  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const syncFromServer = React.useCallback((serverLocale: Locale) => {
    setOverrideLocale((prev) => (prev === serverLocale ? prev : serverLocale));
  }, []);

  const setLocale = React.useCallback(
    async (next: Locale) => {
      const normalized = parseLocale(next);
      setOverrideLocale(normalized);
      document.documentElement.lang = normalized;
      document.cookie = `${LOCALE_COOKIE}=${normalized}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      for (const listener of localeListeners) {
        listener();
      }
      try {
        await setLocaleAction(normalized);
      } catch {
        // Cookie is already updated client-side; ignore transient server action error.
      }
      startTransition(() => {
        router.refresh();
      });
    },
    [router]
  );

  const t = React.useCallback<Translator>(
    (key: TranslationKey, params?: TranslationParams) =>
      translate(locale, key, params),
    [locale]
  );

  const value = React.useMemo<LocaleContextValue>(
    () => ({
      locale,
      intlLocale: getIntlLocale(locale),
      isUpdating,
      setLocale,
      syncFromServer,
      t,
    }),
    [locale, isUpdating, setLocale, syncFromServer, t]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function LocaleHydrator({ locale }: { locale: Locale }) {
  const { syncFromServer } = React.useContext(LocaleContext);
  React.useEffect(() => {
    syncFromServer(locale);
  }, [locale, syncFromServer]);
  return null;
}

export function useLocale() {
  return React.useContext(LocaleContext);
}

export function useTranslations(): Translator {
  return React.useContext(LocaleContext).t;
}

export function getClientLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  return parseLocaleFromCookieHeader(document.cookie);
}
