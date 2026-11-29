export const MAX_IMAGES_PER_PRODUCT = 6;
export const MAX_VARIANTS_PER_PRODUCT = 50;
export const MAX_VARIANT_QUANTITY = 1_000_000;
/** Interactive transaction budget: under load, requests queue on the shop row lock instead of failing. */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;
