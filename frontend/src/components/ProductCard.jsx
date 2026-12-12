import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { getDiscountedPrice } from '../services/api';

export default function ProductCard({ product }) {
  const { addToCart } = useCart();
  const [justAdded, setJustAdded] = useState(false);

  const finalPrice = getDiscountedPrice(product.price, product.discount);

  const handleAdd = () => {
    addToCart(product, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden hover:border-slate-300 transition-colors">
      <Link
        to={`/products/${product.id}`}
        className="relative bg-slate-50 p-4 flex items-center justify-center border-b border-slate-100"
      >
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="h-28 w-full object-contain"
        />
        {product.discount > 0 && (
          <span className="absolute top-2.5 left-2.5 bg-white text-slate-700 text-[11px] font-medium px-2 py-0.5 rounded border border-slate-200">
            {product.discount}% off
          </span>
        )}
      </Link>

      <div className="p-3.5 flex flex-col flex-1">
        <div className="text-[11px] text-slate-500">
          {product.brand} · {product.category}
        </div>

        <Link
          to={`/products/${product.id}`}
          className="mt-1 text-sm font-medium text-slate-900 hover:underline line-clamp-2 min-h-[2.5rem]"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
          <span>Rating {product.rating}</span>
          <span>{product.stock > 0 ? 'In stock' : 'Out of stock'}</span>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-base font-semibold text-slate-900">${finalPrice}</span>
          {product.discount > 0 && (
            <span className="text-xs text-slate-400 line-through">${product.price}</span>
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 mt-auto">
          <button
            type="button"
            onClick={handleAdd}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              justAdded
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {justAdded ? 'Added' : 'Add to Cart'}
          </button>

          <Link
            to={`/products/${product.id}`}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-center border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Details
          </Link>
        </div>
      </div>
    </div>
  );
}
