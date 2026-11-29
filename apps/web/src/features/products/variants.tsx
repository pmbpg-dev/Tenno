import { fa } from '@/constants/fa';
import { cn } from '@/lib/utils';
import type { ProductDetail } from '@/types/api';

/** Availability per color and size. Only an in-stock flag is shown; exact stock levels are never public. */
export function Variants({ variants }: { variants: ProductDetail['variants'] }) {
  if (variants.length === 0) return null;
  const byColor = new Map<string, ProductDetail['variants']>();
  for (const v of variants) byColor.set(v.color, [...(byColor.get(v.color) ?? []), v]);

  return (
    <section aria-labelledby="variants-title" className="space-y-3">
      <h2 id="variants-title" className="text-base font-semibold">{fa.product.variants}</h2>
      <ul className="space-y-3">
        {[...byColor.entries()].map(([color, items]) => (
          <li key={color} className="flex flex-wrap items-center gap-2">
            <span className="min-w-20 text-sm text-muted-foreground">{color}</span>
            <ul className="flex flex-wrap gap-2">
              {items.map((v) => (
                <li
                  key={`${v.color}-${v.size}`}
                  className={cn(
                    'inline-flex h-10 min-w-10 items-center justify-center rounded-button border px-3 text-sm',
                    v.inStock ? 'bg-card' : 'text-muted-foreground line-through opacity-60',
                  )}
                >
                  {v.size}
                  {!v.inStock && <span className="sr-only"> ({fa.product.outOfStock})</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
