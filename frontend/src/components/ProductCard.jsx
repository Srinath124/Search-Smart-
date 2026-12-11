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
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col overflow-hidden group">
      <Link to={`/products/${product.id}`} className="relative bg-slate-50 p-4 flex items-center justify-center">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="h-36 w-full object-contain group-hover:scale-105 transition-transform duration-200"
        />
        {product.discount > 0 && (
          <span className="absolute top-3 left-3 bg-rose-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full shadow-sm">
            {product.discount}% OFF
          </span>
        )}
        <span className="absolute top-3 right-3 bg-white/95 backdrop-blur text-slate-700 text-[11px] font-medium px-2 py-0.5 rounded-full border border-slate-200">
          {product.category}
        </span>
      </Link>

      <div className="p-4 flex flex-col flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
          {product.brand}
        </div>

        <Link
          to={`/products/${product.id}`}
          className="mt-1 text-sm font-semibold text-slate-900 hover:text-indigo-700 line-clamp-2 min-h-[2.5rem]"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2 py-0.5 rounded-md">
            ★ {product.rating}
          </span>
          <span className="text-xs text-slate-500">
            {product.stock > 0 ? 'In Stock' : 'Out of Stock'}
          </span>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-lg font-bold text-slate-900">${finalPrice}</span>
          {product.discount > 0 && (
            <span className="text-xs text-slate-400 line-through">${product.price}</span>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 mt-auto">
          <button
            type="button"
            onClick={handleAdd}
            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
              justAdded
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {justAdded ? 'Added ✓' : 'Add to Cart'}
          </button>

          <Link
            to={`/products/${product.id}`}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-center border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            View Product
          </Link>
        </div>
      </div>
    </div>
  );
}
