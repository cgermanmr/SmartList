'use client';

import { ChevronRight, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import ProductImage from '@/components/ProductImage';
import { useProductPhotos } from '@/components/useProductPhotos';
import { useSepaImages } from '@/components/useSepaImages';
import { formatSize } from '@/lib/format';
import { Price, Product } from '@/lib/models';
import { productImageSrc } from '@/lib/photo';
import { isFromSepa } from '@/lib/product-form';
import { filterProducts } from '@/lib/store';
import { EmptyList, FilterField, OriginPill, ROW_ICON_BUTTON, ShowMore } from './ui';

const PAGE = 50;

/** Pestaña Productos: todos los productos propios por nombre; cada fila abre el detalle; Editar en los cargados a mano */
export default function ProductsTab({ products, prices, query, onQuery, onEdit }: {
  products: Product[]; prices: Price[]; query: string; onQuery: (value: string) => void; onEdit: (product: Product) => void;
}) {
  const [limit, setLimit] = useState(PAGE);
  const sorted = [...filterProducts(products, query)].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const visible = sorted.slice(0, limit);
  // Una consulta de imágenes y una de fotos, para las filas visibles
  const images = useSepaImages(visible.map(p => p.ean));
  const photoUrl = useProductPhotos(visible);

  if (products.length === 0) return <EmptyList title="Todavía no tenés productos" />;

  const priceCount = new Map<string, number>();
  for (const price of prices) priceCount.set(price.productId, (priceCount.get(price.productId) ?? 0) + 1);

  return (
    <>
      <FilterField id="filtro-productos" label="Filtrar productos" value={query}
        onChange={value => { onQuery(value); setLimit(PAGE); }} />
      {sorted.length === 0 ? (
        <p className="py-12 text-center text-lg text-gray-500">Ningún producto coincide con &quot;{query.trim()}&quot;</p>
      ) : (
        <>
          <ul className="card mt-4 divide-y divide-gray-200 overflow-hidden">
            {visible.map(product => {
              const count = priceCount.get(product.id) ?? 0;
              const details = [
                product.brand,
                product.size !== undefined && product.sizeUnit ? formatSize(product.size, product.sizeUnit) : undefined,
              ].filter(Boolean).join(' · ');
              const fromSepa = isFromSepa(product);
              return (
                <li key={product.id} className="flex items-center">
                  <Link href={`/product/${product.id}`} className="list-row min-w-0 flex-1">
                    <ProductImage name={product.name} size={40}
                      src={productImageSrc(product, photoUrl(product), product.ean ? images.get(product.ean) : undefined)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{product.name}</span>
                      {details && <span className="block truncate text-sm text-gray-600">{details}</span>}
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
                        <OriginPill fromSepa={fromSepa} />
                        {count === 0 ? 'Sin precios' : count === 1 ? '1 precio' : `${count} precios`}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gray-500" />
                  </Link>
                  {/* Spec 42: solo los cargados a mano; un producto de Precios Claros lleva los datos del catálogo */}
                  {fromSepa ? (
                    // El mismo lugar vacío: los chevrons quedan alineados
                    <span aria-hidden="true" className="mr-1 w-11 shrink-0" />
                  ) : (
                    <button type="button" onClick={() => onEdit(product)} aria-label={`Editar ${product.name}`}
                      className={`${ROW_ICON_BUTTON} mr-1`}>
                      <Pencil aria-hidden="true" className="size-5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <ShowMore remaining={sorted.length - limit} step={PAGE} onMore={() => setLimit(l => l + PAGE)} />
        </>
      )}
    </>
  );
}
