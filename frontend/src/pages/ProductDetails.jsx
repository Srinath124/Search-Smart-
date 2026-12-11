import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { fetchProductById, getDiscountedPrice } from '../services/api';

export default function ProductDetails() {
  const { id } = useParams();
  const { addToCart, openCart } = useCart();

  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setQuantity(1);

    fetchProductById(id)
      .then((data) => {
        if (!active) return;
        setProduct(data.product);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Product not found');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-black text-slate-900">Product Not Found</h1>
        <p className="text-sm text-slate-500 mt-2">{error}</p>
        <Link
          to="/products"
          className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          Back to Products
        </Link>
      </div>
    );
  }

  const finalPrice = getDiscountedPrice(product.price, product.discount);
  const inStock = product.stock > 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-indigo-600">Home</Link>
        <span>/</span>
        <Link
          to={`/products?category=${encodeURIComponent(product.category)}`}
          className="hover:text-indigo-600"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-medium truncate">{product.name}</span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden grid md:grid-cols-12">
        <div className="md:col-span-5 bg-slate-50 p-8 flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-200">
          <img
            src={product.image}
            alt={product.name}
            className="w-full max-w-xs h-64 object-contain"
          />
        </div>

        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold uppercase tracking-wider">
                {product.brand}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
                {product.category}
              </span>
              <span className="ml-auto text-xs font-mono text-slate-400">
                ID #{product.id}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
              {product.name}
            </h1>

            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-1 rounded-lg">
                ★ {product.rating} / 5.0
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                  inStock
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {inStock ? `In Stock (${product.stock} units available)` : 'Out of Stock'}
              </span>
            </div>

            <div className="pt-2 flex items-baseline gap-3">
              <span className="text-3xl font-black text-slate-900">${finalPrice}</span>
              {product.discount > 0 && (
                <>
                  <span className="text-base text-slate-400 line-through">
                    ${product.price}
                  </span>
                  <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                    Save {product.discount}%
                  </span>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Product Description
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">
                {product.description}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-slate-300 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3.5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                −
              </button>
              <span className="px-4 py-2.5 text-sm font-bold text-slate-900 bg-slate-50">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))}
                className="px-3.5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={!inStock}
              onClick={() => {
                addToCart(product, quantity);
                openCart();
              }}
              className="flex-1 py-3 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-bold transition-colors shadow-sm"
            >
              Add to Cart — ${(finalPrice * quantity).toFixed(2)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
