/**
 * Banner/collection links are shown to every visitor, so they are restricted: a path inside our own site
 * ("/search?categorySlug=men") or an https URL. Anything else, including javascript: and data: URLs, is refused.
 */
export const SAFE_LINK_REGEX = /^(\/(?!\/)[^\s<>"']*|https:\/\/[^\s<>"']+)$/;

export const isSafeLink = (value: string): boolean => SAFE_LINK_REGEX.test(value);

/** Only images WE stored may be used as banner/collection images (never an arbitrary external URL). */
export function isOurContentKey(key: string | null): key is string {
  return key !== null && key.startsWith('content/') && !key.includes('..');
}
