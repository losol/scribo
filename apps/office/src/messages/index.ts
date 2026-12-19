import { createContext, useContext } from 'react';

import { en } from './en';
import { type Messages, nb } from './nb';

export type { Messages };

export const LOCALES = ['nb', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'nb';

export const CATALOGS: Record<Locale, Messages> = { nb, en };

/** What each language calls itself, for the switch. */
export const LOCALE_NAMES: Record<Locale, string> = { nb: 'Norsk', en: 'English' };

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

export interface LocaleContextValue {
  locale: Locale;
  m: Messages;
  setLocale: (locale: Locale) => void;
}

export const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  m: CATALOGS[DEFAULT_LOCALE],
  setLocale: () => {},
});

/** The words of the chosen language. */
export function useMessages(): Messages {
  return useContext(LocaleContext).m;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

/** A time as a person reads it: the clock for today, else the date. */
export function formatWhen(iso: string, locale: Locale, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tag = locale === 'nb' ? 'nb-NO' : 'en-GB';
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit' }).format(date)
    : new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', year: 'numeric' }).format(
        date
      );
}

/** Names as a person reads a list of them: «A, B og C», «A, B and C». */
export function listOf(names: readonly string[], locale: Locale): string {
  return new Intl.ListFormat(locale === 'nb' ? 'nb-NO' : 'en-GB', {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}
