import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Truck,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { useCart } from './CartContext';
import { formatCurrency } from '../../utils/formatters';
import { CartItem } from '../../types';
import { FREE_SHIPPING_THRESHOLD } from '../../config/store';

export const CartPage: React.FC = () => {
  const { cart, isLoading, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();

  const [draftQuantities, setDraftQuantities] = useState<Record<string, string>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  useEffect(() => {
    if (cart?.items) {
      const next: Record<string, string> = {};
      cart.items.forEach((it) => {
        next[it.id] = String(it.quantity);
      });
      setDraftQuantities(next);
    }
  }, [cart?.items]);

  const items = cart?.items || [];
  const totalAmount = cart?.total_amount || 0;
  const totalSavings = cart?.total_savings || 0;
  const originalTotal = cart?.original_total || totalAmount + totalSavings;
  const freeShippingThreshold = FREE_SHIPPING_THRESHOLD;
  const progressPercent = Math.min(100, Math.round((totalAmount / freeShippingThreshold) * 100));
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - totalAmount);
  const qualifiesForFreeShipping = totalAmount >= freeShippingThreshold;

  const hasMinQtyViolation = items.some((it) => it.quantity < (it.min_order_quantity || 1));
  const hasStockViolation = items.some((it) => it.quantity > it.available_stock);
  const canCheckout = items.length > 0 && !hasMinQtyViolation && !hasStockViolation;

  const applyQuantity = async (item: CartItem, nextQty: number) => {
    const minQty = item.min_order_quantity || 1;
    setCartError(null);

    if (Number.isNaN(nextQty) || nextQty < minQty) {
      setDraftQuantities((prev) => ({ ...prev, [item.id]: String(item.quantity) }));
      setCartError(`${item.product_name} requires a minimum order quantity of ${minQty} units.`);
      return;
    }

    if (nextQty > item.available_stock) {
      setDraftQuantities((prev) => ({ ...prev, [item.id]: String(item.quantity) }));
      setCartError(`Only ${item.available_stock} units of ${item.product_name} are available in stock.`);
      return;
    }

    if (nextQty === item.quantity) return;

    try {
      setBusyItemId(item.id);
      await updateQuantity(item.id, nextQty);
    } catch (err: any) {
      setDraftQuantities((prev) => ({ ...prev, [item.id]: String(item.quantity) }));
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Could not update item quantity.';
      setCartError(msg);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemove = async (item: CartItem) => {
    setCartError(null);
    try {
      setBusyItemId(item.id);
      await removeItem(item.id);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Failed to remove item from cart.';
      setCartError(msg);
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2C6291] hover:text-[#1C4263] mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Continue Shopping</span>
          </Link>
          <h1 className="text-xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShoppingBag className="h-6 w-6 sm:h-7 sm:w-7 text-[#2C6291] shrink-0" />
            <span>Shopping Cart</span>
            {items.length > 0 && (
              <span className="text-xs sm:text-sm font-bold px-2.5 py-0.5 rounded-full bg-[#EBF2F7] text-[#2C6291]">
                {cart?.total_items || 0} {cart?.total_items === 1 ? 'item' : 'items'}
              </span>
            )}
          </h1>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            disabled={!canCheckout}
            onClick={() => navigate('/checkout')}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2C6291] hover:bg-[#1C4263] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold shadow-md shadow-[#2C6291]/20 transition-all"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Inline Cart Error */}
      {cartError && (
        <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="font-semibold">{cartError}</span>
        </div>
      )}

      {/* Empty Cart State */}
      {!isLoading && items.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-8 sm:p-14 text-center max-w-xl mx-auto my-6">
          <div className="h-16 w-16 rounded-2xl bg-[#EBF2F7] text-[#2C6291] flex items-center justify-center mx-auto mb-4">
            <ShoppingBag className="h-8 w-8" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900">Your shopping cart is empty</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 mb-6">
            Add multiple products from our catalog to build your order and review totals before checkout.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/shop"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2C6291] hover:bg-[#1C4263] text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Continue Shopping</span>
            </Link>
            <button
              type="button"
              disabled
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-100 text-slate-400 text-xs sm:text-sm font-bold cursor-not-allowed"
            >
              <span>Checkout Disabled (Empty Cart)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Cart Items */}
          <div className="lg:col-span-8 space-y-3.5">
            {items.map((item) => {
              const minQty = item.min_order_quantity || 1;
              const isBusy = busyItemId === item.id;
              const hasDiscount =
                item.is_discount_active || (item.original_price && item.original_price > item.unit_price);
              const itemExceedsStock = item.quantity > item.available_stock;
              const itemBelowMoq = item.quantity < minQty;

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row gap-4"
                >
                  {/* Product Image */}
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center self-start">
                    {item.product_image ? (
                      <img
                        src={item.product_image}
                        alt={item.product_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ShoppingBag className="h-7 w-7 text-slate-300" />
                    )}
                  </div>

                  {/* Product Details & Controls */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 break-words">
                          {item.product_name}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          SKU: {item.product_sku}
                        </p>

                        {/* Unit Price & Discount */}
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          {hasDiscount ? (
                            <>
                              <span className="text-xs text-slate-400 line-through">
                                {formatCurrency(item.original_price || item.unit_price)}
                              </span>
                              <span className="text-sm font-black text-emerald-700">
                                {formatCurrency(item.unit_price)}
                              </span>
                              {item.discount_percent ? (
                                <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  {item.discount_percent}% OFF
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-sm font-bold text-[#2C6291]">
                              {formatCurrency(item.unit_price)}{' '}
                              <span className="text-[11px] font-normal text-slate-400">
                                / {item.unit_of_measure}
                              </span>
                            </span>
                          )}

                          {minQty > 1 && (
                            <span className="text-[10px] font-bold text-[#2C6291] bg-[#EBF2F7] px-2 py-0.5 rounded border border-[#2C6291]/20">
                              MOQ: {minQty}
                            </span>
                          )}
                          <span className="text-[10px] font-semibold text-slate-500">
                            {item.available_stock} in stock
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(item)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 disabled:opacity-40"
                        title="Remove item"
                        aria-label={`Remove ${item.product_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Validation warnings if stock changed */}
                    {(itemBelowMoq || itemExceedsStock) && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>
                          {itemExceedsStock
                            ? `Requested quantity (${item.quantity}) exceeds available stock (${item.available_stock}).`
                            : `Minimum order quantity is ${minQty}. Please increase quantity.`}
                        </span>
                      </div>
                    )}

                    {/* Quantity Selector & Line Subtotal */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden">
                          <button
                            type="button"
                            disabled={isBusy || item.quantity <= minQty}
                            onClick={() => applyQuantity(item, item.quantity - 1)}
                            className="h-9 w-9 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 disabled:opacity-30 transition-colors"
                            aria-label={`Decrease quantity of ${item.product_name}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
                            min={minQty}
                            max={item.available_stock}
                            aria-label={`Quantity for ${item.product_name}`}
                            value={draftQuantities[item.id] ?? String(item.quantity)}
                            onChange={(e) =>
                              setDraftQuantities((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            onBlur={() => {
                              const parsed = parseInt(draftQuantities[item.id] || '', 10);
                              applyQuantity(item, parsed);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-14 h-9 text-center text-xs sm:text-sm font-bold text-slate-900 bg-white border-x border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2C6291]"
                          />
                          <button
                            type="button"
                            disabled={isBusy || item.quantity >= item.available_stock}
                            onClick={() => applyQuantity(item, item.quantity + 1)}
                            className="h-9 w-9 flex items-center justify-center text-slate-600 hover:bg-slate-200/70 disabled:opacity-30 transition-colors"
                            aria-label={`Increase quantity of ${item.product_name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[11px] text-slate-400 block">Item Subtotal</span>
                        <span className="text-sm sm:text-base font-black text-slate-900">
                          {formatCurrency(item.subtotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Order Summary */}
          <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4 lg:sticky lg:top-24">
            <h2 className="text-base font-black text-slate-900">Order Summary</h2>

            {/* Free Shipping Progress */}
            <div className="bg-[#EBF2F7] border border-[#2C6291]/15 rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className="flex items-center gap-1.5 text-[#2C6291]">
                  <Truck className="h-4 w-4 shrink-0" />
                  {qualifiesForFreeShipping ? (
                    <span className="text-[#6F9128] flex items-center gap-1 font-black">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#9AC640]" />
                      Free Islandwide Shipping Unlocked!
                    </span>
                  ) : (
                    <span>Add {formatCurrency(remainingForFreeShipping)} for Free Shipping</span>
                  )}
                </span>
                <span className="text-[11px] font-mono text-slate-500">{progressPercent}%</span>
              </div>
              <div className="w-full bg-white rounded-full h-2 overflow-hidden border border-[#2C6291]/20">
                <div
                  className="h-full bg-gradient-to-r from-[#2C6291] via-[#4C9091] to-[#9AC640] rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 text-xs sm:text-sm pt-1">
              <div className="flex justify-between text-slate-600">
                <span>Cart Subtotal ({cart?.total_items || 0} units)</span>
                <span className="font-semibold text-slate-900">{formatCurrency(originalTotal)}</span>
              </div>
              {totalSavings > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1.5 rounded-xl border border-emerald-200">
                  <span>Total Discount Savings</span>
                  <span>-{formatCurrency(totalSavings)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Islandwide Delivery</span>
                <span className={`font-bold ${qualifiesForFreeShipping ? 'text-[#6F9128]' : 'text-slate-700'}`}>
                  {qualifiesForFreeShipping ? 'FREE' : 'Calculated at Dispatch'}
                </span>
              </div>
              <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                <span className="font-black text-slate-900">Final Total</span>
                <span className="text-xl font-black text-[#2C6291]">{formatCurrency(totalAmount)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={!canCheckout}
              onClick={() => navigate('/checkout')}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#2C6291] hover:bg-[#1C4263] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-extrabold text-xs sm:text-sm shadow-md shadow-[#2C6291]/25 transition-all"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Proceed to Checkout</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <Link
              to="/shop"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Continue Shopping</span>
            </Link>

            <p className="text-center text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
              <span>Bank Transfer & WhatsApp Order Coordination</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
