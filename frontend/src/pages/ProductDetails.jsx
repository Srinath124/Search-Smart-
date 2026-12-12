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
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-80 rounded-lg bg-slate-200/70" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Product Not Found</h1>
        <p className="text-sm text-slate-500 mt-2">{error}</p>
        <Link
          to="/products"
          className="inline-block mt-5 px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          Back to Products
        </Link>
      </div>
    );
  }

  const finalPrice = getDiscountedPrice(product.price, product.discount);
  const inStock = product.stock > 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-slate-900">
          Search
        </Link>
        <span>/</span>
        <Link
          to={`/products?category=${encodeURIComponent(product.category)}`}
          className="hover:text-slate-900"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-medium truncate">{product.name}</span>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden grid md:grid-cols-12">
        <div className="md:col-span-5 bg-slate-50 p-8 flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-200">
          <img
            src={product.image}
            alt={product.name}
            className="w-full max-w-xs h-56 object-contain"
          />
        </div>

        <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-800">{product.brand}</span>
              <span>·</span>
              <span>{product.category}</span>
              <span className="ml-auto font-mono text-slate-400">#{product.id}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>Rating: {product.rating} / 5.0</span>
              <span>·</span>
              <span>
                {inStock ? `In stock (${product.stock} units)` : 'Out of stock'}
              </span>
              {product.frequency > 0 && (
                <>
                  <span>·</span>
                  <span>Search selections: {product.frequency}</span>
                </>
              )}
            </div>

            <div className="pt-1 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold text-slate-900">${finalPrice}</span>
              {product.discount > 0 && (
                <>
                  <span className="text-sm text-slate-400 line-through">
                    ${product.price}
                  </span>
                  <span className="text-xs text-slate-600">
                    Save {product.discount}%
                  </span>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Description
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">
                {product.description}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-slate-300 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                −
              </button>
              <span className="px-3.5 py-2 text-sm font-medium text-slate-900 bg-slate-50">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))}
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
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
              className="flex-1 py-2.5 px-5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium transition-colors"
            >
              Add to Cart — ${(finalPrice * quantity).toFixed(2)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
