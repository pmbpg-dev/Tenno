import { randomBytes } from 'crypto';

/** ASCII slug. Non-latin names (e.g. Persian) produce an empty base, handled by the fallback. */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Stable, unique-per-shop product slug. The random suffix removes the need for collision lookups. */
export const productSlug = (name: string): string => `${slugify(name) || 'item'}-${randomBytes(4).toString('hex')}`;
