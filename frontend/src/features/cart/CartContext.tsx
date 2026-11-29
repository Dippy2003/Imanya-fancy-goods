import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ShoppingBag, X } from 'lucide-react';
import { Cart } from '../../types';
import { publicApi } from '../../services/endpoints';
import { subscribeCatalogUpdated } from '../../utils/catalogSync';
import { useAuth } from '../auth/AuthContext';

interface CartToast {
  id: number;
  message: string;
}

interface CartContextType {
  cart: Cart | null;
  isLoading: boolean;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  fetchCart: () => Promise<void>;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<CartToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  const fetchCart = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await publicApi.getCart();
      if (res.success && res.data) {
        setCart(res.data);
      }
    } catch (err) {
      console.error('Failed to load cart', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCart();
  }, [fetchCart, isAuthenticated, user?.id]);

  // Refresh cart pricing whenever CartDrawer opens or Admin updates catalog discounts
  useEffect(() => {
    if (isCartOpen) {
      fetchCart();
    }
  }, [isCartOpen, fetchCart]);

  useEffect(() => {
    const unsubscribe = subscribeCatalogUpdated(() => {
      fetchCart();
    });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchCart();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [fetchCart]);

  const addToCart = async (productId: string, quantity: number) => {
    const res = await publicApi.addToCart(productId, quantity);
    if (res.success && res.data) {
      setCart(res.data);
      showToast('Product added to cart');
    }
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    const res = await publicApi.updateCartItem(itemId, quantity);
    if (res.success && res.data) {
      setCart(res.data);
    }
  };

  const removeItem = async (itemId: string) => {
    await publicApi.removeCartItem(itemId);
    await fetchCart();
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        isLoading,
        isCartOpen,
        setIsCartOpen,
        fetchCart,
        addToCart,
        updateQuantity,
        removeItem,
      }}
    >
      {children}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-3 right-3 sm:left-6 sm:right-auto sm:max-w-sm z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center justify-between gap-3 animate-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-5 w-5 text-[#9AC640] shrink-0" />
            <span className="text-xs sm:text-sm font-bold truncate">{toast.message}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              to="/cart"
              onClick={() => setToast(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#9AC640] hover:bg-[#88B035] text-white text-[11px] font-black transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="h-3 w-3" />
              <span>View Cart</span>
            </Link>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};
