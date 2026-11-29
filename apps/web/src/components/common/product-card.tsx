import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { SaveButton } from "@/features/saved/saved-status-provider";
import { fa } from "@/constants/fa";
import type { ProductSummary } from "@/types/api";
import { MediaImage } from "./media-image";

export function ProductCard({
  product,
  priority = false,
}: {
  product: ProductSummary;
  priority?: boolean;
}) {
  return (
    <article className="group relative border p-1 rounded-2xl">
      <Link
        href={`/shops/${product.shop.slug}/products/${product.slug}`}
        className="block"
      >
        <div className="relative aspect-[4/5] overflow-hidden rounded-card border bg-muted">
          <MediaImage
            src={product.image}
            alt={product.name}
            priority={priority}
            sizes="(min-width:1536px) 20vw, (min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw"
            className="transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transform-none"
          />
          {!product.inStock && (
            <Badge
              variant="muted"
              className="absolute start-3 bottom-3 bg-card/90"
            >
              {fa.product.outOfStock}
            </Badge>
          )}
        </div>
        <div className="mt-3 space-y-0.5 px-1">
          <h3 className="line-clamp-1 text-base font-medium">{product.name}</h3>
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {product.shop.shopName}
          </p>
        </div>
      </Link>
      {/* Sibling of the link (not inside it) so the button is valid HTML and independently focusable. */}
      <SaveButton id={product.id} className="absolute end-3 top-3" />
    </article>
  );
}
