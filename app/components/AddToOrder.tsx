'use client';

import { useApp } from '@/app/context/AppContext';
import type { Product } from '@/app/data/catalog';

// "Add to Order" button for a product card. Once the item is in the order it turns into a - 1 + stepper
// showing how many are in the order (- at 1 takes it out again). Used on the main page and in search results.
export default function AddToOrder({ product }: { product: Product }) {
  const { cart, addToCart, updateQuantity } = useApp();
  const quantity = cart.find((l) => l.id === product.id)?.quantity ?? 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col items-center gap-1.5 shrink-0"
    >
      {product.coverImage && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={product.coverImage}
          alt={product.title}
          className="h-16 w-12 object-contain rounded-md border border-slate-200 bg-white p-0.5 shadow-xs"
        />
      )}

      {quantity === 0 ? (
        <button
          type="button"
          onClick={() =>
            addToCart({
              id: product.id,
              title: product.title,
              price: product.price,
              coverImage: product.coverImage,
              keyword: product.keyword,
              issue: product.issue,
              catalog: product.catalog,
            })
          }
          className="bg-red-600 text-white text-xs font-medium px-3.5 py-2 rounded-xl hover:bg-red-700 transition active:scale-95 shrink-0"
        >
          Add to Order
        </button>
      ) : (
        <div
          className="flex items-center bg-red-600 text-white rounded-xl shrink-0 overflow-hidden"
          role="group"
          aria-label={`Quantity of ${product.title} in your order`}
        >
          <button
            type="button"
            aria-label="Remove one from order"
            onClick={() => updateQuantity(product.id, quantity - 1)}
            className="w-8 h-8 font-bold text-base hover:bg-red-700 active:scale-95 transition"
          >
            &minus;
          </button>
          <span className="min-w-6 text-center text-sm font-bold" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Add one more to order"
            disabled={quantity >= 99}
            onClick={() => updateQuantity(product.id, quantity + 1)}
            className="w-8 h-8 font-bold text-base hover:bg-red-700 disabled:opacity-50 active:scale-95 transition"
          >
            +
          </button>
        </div>
      )}
    </div>
  );
}