import { Link, NavLink, useSearchParams } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import SearchBar from './SearchBar';

export default function Navbar() {
  const { itemCount, openCart } = useCart();
  const [searchParams] = useSearchParams();
  const activePrefix = searchParams.get('prefix') || '';

  const navLinkClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-700 text-white'
        : 'text-indigo-100 hover:text-white hover:bg-indigo-800/60'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-indigo-950 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* SearchSmart Logo */}
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 font-black text-lg flex items-center justify-center shadow">
            S
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight leading-none">
              Search<span className="text-amber-400">Smart</span>
            </div>
            <div className="text-[10px] text-indigo-300 font-medium tracking-wider uppercase">
              Trie Search Commerce
            </div>
          </div>
        </Link>

        {/* Prominent Real-Time Search Bar */}
        <div className="order-3 lg:order-2 w-full lg:flex-1 lg:max-w-2xl">
          <SearchBar initialQuery={activePrefix} />
        </div>

        {/* Navigation & Cart */}
        <nav className="order-2 lg:order-3 flex items-center gap-1 sm:gap-2">
          <NavLink to="/" className={navLinkClass} end>
            Home
          </NavLink>
          <Link
            to="/#categories"
            className="px-3 py-1.5 rounded-lg text-sm font-medium text-indigo-100 hover:text-white hover:bg-indigo-800/60 transition-colors"
          >
            Categories
          </Link>
          <NavLink to="/products" className={navLinkClass}>
            Products
          </NavLink>
          <NavLink to="/performance" className={navLinkClass}>
            Search Performance
          </NavLink>

          <button
            type="button"
            onClick={openCart}
            aria-label="Open shopping cart"
            className="ml-1 relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-800 hover:bg-indigo-700 border border-indigo-700 text-sm font-semibold transition-colors"
          >
            <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2 9m12-9l2 9m-9 0a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z" />
            </svg>
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-bold">
              {itemCount}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
