/**
 * Pure helpers that turn what a user typed into safe, predictable search tokens.
 * Used by search, suggestions and anything else that matches text.
 */
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const MAX_TOKENS = 5;

const ARABIC_TO_PERSIAN: Record<string, string> = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک' };
const PERSIAN_TO_ARABIC: Record<string, string> = { 'ی': 'ي', 'ک': 'ك' };

const mapChars = (s: string, map: Record<string, string>): string => s.replace(/./gu, (c) => map[c] ?? c);

export function normalizeDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/**
 * Splits input into at most 5 lower-case tokens. LIKE wildcards (% _ \) are removed so a user typing "100%"
 * cannot turn a search into "match everything". Zero-width joiners (common in Persian) act as spaces.
 */
export function tokenize(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const cleaned = normalizeDigits(raw)
    .replace(/[%_\\]/g, ' ')
    .replace(/[\u200c\u200d\u200e\u200f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!cleaned) return [];
  return [...new Set(cleaned.split(' '))].slice(0, MAX_TOKENS);
}

/**
 * Persian text is stored with either the Persian or the Arabic forms of ی and ک depending on the keyboard
 * used. A token therefore matches if ANY of its spellings matches.
 */
export function textVariants(token: string): string[] {
  return [...new Set([token, mapChars(token, ARABIC_TO_PERSIAN), mapChars(token, PERSIAN_TO_ARABIC)])];
}
