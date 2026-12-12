import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { getDiscountedPrice } from '../services/api';

export default function Cart() {
  const {
    items,
    isCartOpen,
    closeCart,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    clearCart,
    itemCount,
    subtotal,
    totalSavings,
    totalPrice,
  } = useCart();

  if (!isCartOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/30"
        onClick={closeCart}
        aria-hidden="true"
      />

      <aside
        aria-label="Shopping Cart"
        className="relative w-full max-w-md bg-white h-full shadow-lg border-l border-slate-200 flex flex-col z-10"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your Shopping Cart</h2>
            <p className="text-xs text-slate-500">
              {itemCount} {itemCount === 1 ? 'item' : 'items'} selected
            </p>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-16 h-16 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2 9m12-9l2 9m-9 0a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-slate-800">Your cart is empty</p>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                Use the Trie search bar or browse categories to add items.
              </p>
              <Link
                to="/products"
                onClick={closeCart}
                className="inline-block px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-md"
              >
                Browse Products
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const unitPrice = getDiscountedPrice(item.price, item.discount);
              const lineTotal = (unitPrice * item.quantity).toFixed(2);

              return (
                <div
                  key={item.id}
                  className="flex gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-16 h-16 rounded-lg object-contain bg-slate-50 border border-slate-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/products/${item.id}`}
                      onClick={closeCart}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-700 line-clamp-1"
                    >
                      {item.name}
                    </Link>
                    <div className="text-xs text-slate-500 mt-0.5">
                      ${unitPrice} each
                      {item.discount > 0 && (
                        <span className="ml-2 text-emerald-600 font-medium">
                          ({item.discount}% off)
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => decreaseQuantity(item.id)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          −
                        </button>
                        <span className="px-2.5 py-1 text-xs font-semibold text-slate-900 bg-slate-50">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => increaseQuantity(item.id)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-slate-900">${lineTotal}</span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="text-xs text-rose-600 hover:text-rose-700 font-medium"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex justify-between text-xs text-slate-600">
              <span>Subtotal ({itemCount} items)</span>
              <span className="font-medium text-slate-900">${subtotal.toFixed(2)}</span>
            </div>
            {totalSavings > 0 && (
              <div className="flex justify-between text-xs text-emerald-700">
                <span>Discount Savings</span>
                <span className="font-semibold">−${totalSavings.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-xs text-slate-600">
              <span>Shipping</span>
              <span className="font-medium text-emerald-700">FREE</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-base font-bold text-slate-900">
              <span>Total Price</span>
              <span>${totalPrice.toFixed(2)}</span>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={clearCart}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  alert(`Order summary verified for $${totalPrice.toFixed(2)} (Demo checkout — no payment gateway required).`);
                }}
                className="flex-1 py-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
              >
                Proceed to Checkout
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
