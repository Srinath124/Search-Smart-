import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import Navbar from './components/Navbar';
import Cart from './components/Cart';
import Home from './pages/Home';
import Products from './pages/Products';
import ProductDetails from './pages/ProductDetails';
import Performance from './pages/Performance';

function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <CartProvider>
        <div className="min-h-screen flex flex-col bg-slate-50">
          <Navbar />
          <Cart />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/products" element={<Products />} />
              <Route path="/products/:id" element={<ProductDetails />} />
              <Route path="/performance" element={<Performance />} />
            </Routes>
          </main>
          <footer className="bg-slate-900 text-slate-400 text-xs py-6 mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
              <div>
                <strong className="text-white">SearchSmart</strong> — Intelligent E-Commerce Powered by a Custom Trie (Prefix Tree)
              </div>
              <div>Node.js · Express · React · Tailwind CSS</div>
            </div>
          </footer>
        </div>
      </CartProvider>
    </BrowserRouter>
  );
}
