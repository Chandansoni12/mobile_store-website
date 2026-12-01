import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Minus, Plus, Trash2, X } from 'lucide-react';
import { CartItem, OrderConfirmation, OrderFormState, VisitorProfile } from '../types/store';
import { getDemoOrders, recordDemoVisitor, saveDemoOrders } from '../utils/demoStorage';
import {
  buildPurchaseLink,
  computeCartTotals,
  formatMoney,
  generateOrderNumber,
} from '../utils/pricing';

interface OrderModalProps {
  open: boolean;
  items: CartItem[];
  mode: 'bag' | 'express';
  visitorProfile?: VisitorProfile | null;
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onOrderComplete: (confirmation: OrderConfirmation, wasExpress: boolean) => void;
  onCopyLink: (url: string) => void;
  onClose: () => void;
}

const INITIAL_FORM: OrderFormState = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  postalCode: '',
  paymentMethod: 'card',
};

export const OrderModal: React.FC<OrderModalProps> = ({
  open,
  items,
  mode,
  visitorProfile,
  onUpdateQuantity,
  onRemoveItem,
  onOrderComplete,
  onCopyLink,
  onClose,
}) => {
  const [form, setForm] = useState<OrderFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof OrderFormState, string>>>({});
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !visitorProfile) return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || visitorProfile.name,
      phone: prev.phone || visitorProfile.phone,
    }));
  }, [open, visitorProfile]);

  const totals = useMemo(() => computeCartTotals(items), [items]);

  if (!open) return null;

  const validate = (): boolean => {
    const next: Partial<Record<keyof OrderFormState, string>> = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (form.phone.replace(/\D/g, '').length < 7) {
      next.phone = 'Enter a valid phone number.';
    }
    if (form.address.trim().length < 5) next.address = 'Enter your street delivery address.';
    if (form.city.trim().length < 2) next.city = 'Enter your city.';
    if (form.postalCode.trim().length < 3) next.postalCode = 'Enter your postal / ZIP code.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || submitting) return;
    if (!validate()) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: visitorProfile?.visitorId,
          items: items.map((item) => ({
            brandId: item.brandId,
            modelId: item.model.id,
            storageCapacity: item.storageCapacity,
            gradeId: item.gradeId,
            quantity: item.quantity,
          })),
          customer: { ...form },
        }),
      });
      const data = (await res.json()) as { order?: OrderConfirmation; error?: string };
      if (!res.ok || !data.order) {
        setSubmitError(data.error ?? 'Could not complete order. Please try again.');
        return;
      }

      setConfirmation(data.order);
      onOrderComplete(data.order, mode === 'express');
    } catch {
      // Fallback local confirmation when backend server is unreachable (e.g. static demo deploy)
      const order: OrderConfirmation = {
        orderNumber: generateOrderNumber(),
        createdAt: new Intl.DateTimeFormat('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date()),
        status: 'Confirmed',
        items: items.map((item) => ({ ...item })),
        firstHandTotal: totals.firstHandTotal,
        secondHandSubtotal: totals.secondHandSubtotal,
        bundleDiscount: totals.bundleDiscount,
        finalTotal: totals.finalTotal,
        totalSavings: totals.totalSavingsVsNew,
        customer: { ...form },
      };
      saveDemoOrders([order, ...getDemoOrders()]);
      recordDemoVisitor({
        visitorId: visitorProfile?.visitorId,
        name: order.customer.fullName,
        phone: order.customer.phone,
        source: 'order',
        action: `Ordered ${order.orderNumber}`,
        isOrder: true,
      });
      setConfirmation(order);
      onOrderComplete(order, mode === 'express');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseAndReset = () => {
    setConfirmation(null);
    setErrors({});
    onClose();
  };

  const handleCopySummary = () => {
    if (!confirmation) return;
    const summary = `REDIAL® Order ${confirmation.orderNumber} — ${confirmation.items
      .map((i) => `${i.brandName} ${i.model.name} (${i.storageCapacity}, Grade ${i.gradeId}) x${i.quantity}`)
      .join(', ')} | Paid: ${formatMoney(confirmation.finalTotal)} (Saved ${formatMoney(
      confirmation.totalSavings
    )} vs 1st-hand retail)`;
    onCopyLink(summary);
    setCopiedOrder(true);
    window.setTimeout(() => setCopiedOrder(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={confirmation ? 'Order Confirmed Receipt' : 'Order Now Checkout'}
      className="fixed inset-0 z-[80] bg-black/35 backdrop-blur-[2px] flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseAndReset();
      }}
    >
      <div className="w-full max-w-[540px] bg-white border-l border-black h-full flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-black/35">
          <div>
            <div className="font-cap text-[11px] text-[#6f6f6f]">
              {confirmation
                ? 'CERTIFIED SECOND-HAND DISPATCH'
                : mode === 'express'
                ? 'EXPRESS ORDER NOW'
                : `SHOPPING BAG · ${totals.itemCount} ${totals.itemCount === 1 ? 'DEVICE' : 'DEVICES'}`}
            </div>
            <h2 className="font-display-light text-[28px] leading-none m-0 mt-1">
              {confirmation ? `ORDER ${confirmation.orderNumber}` : 'ORDER CHECKOUT'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseAndReset}
            aria-label="Close order checkout"
            className="w-10 h-10 rounded-full border border-dashed border-black bg-white text-black flex items-center justify-center hover:bg-black hover:text-white hover:border-solid transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto receipt-scroll p-6">
          {confirmation ? (
            /* Confirmed Order Thermal Receipt View */
            <div className="space-y-5">
              <div className="border border-black p-4 bg-[#f8f8f8]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-cap text-[11px] text-black">
                    STATUS · CONFIRMED & PREPARING SHIPMENT
                  </span>
                  <span className="font-cap text-[11px] text-[#6f6f6f]">
                    {confirmation.createdAt}
                  </span>
                </div>
                <p className="text-[14px] text-black mt-2 mb-0">
                  Thank you, <strong>{confirmation.customer.fullName}</strong>. Your certified
                  second-hand order <strong>{confirmation.orderNumber}</strong> is confirmed and
                  scheduled for insured courier dispatch to {confirmation.customer.address},{' '}
                  {confirmation.customer.city} {confirmation.customer.postalCode}.
                </p>
              </div>

              <div className="border-t border-b border-dashed border-black/35 py-3 space-y-2.5">
                {confirmation.items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-start justify-between gap-3 text-[13px] tabular-nums"
                  >
                    <div>
                      <div className="font-cap text-[12px] text-black">
                        {item.brandName} {item.model.name} × {item.quantity}
                      </div>
                      <div className="text-[12px] text-[#6f6f6f]">
                        {item.storageCapacity} · Grade {item.gradeId} · 12-Month Warranty
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-[#6f6f6f] line-through">
                        {formatMoney(item.firstHandPrice * item.quantity)}
                      </div>
                      <div className="italic text-[14px] text-black">
                        {formatMoney(item.secondHandPrice * item.quantity)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-[13px] tabular-nums">
                <div className="flex justify-between text-[#6f6f6f]">
                  <span className="font-cap text-[11px]">1ST-HAND RETAIL VALUE</span>
                  <span className="line-through">{formatMoney(confirmation.firstHandTotal)}</span>
                </div>
                {confirmation.bundleDiscount > 0 && (
                  <div className="flex justify-between text-black">
                    <span className="font-cap text-[11px]">MULTI-UNIT BUNDLE (−5%)</span>
                    <span>−{formatMoney(confirmation.bundleDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-black">
                  <span className="font-cap text-[11px]">TOTAL SAVED VS BUYING NEW</span>
                  <span className="italic">−{formatMoney(confirmation.totalSavings)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-dashed border-black/35">
                  <span className="font-cap text-[12px] text-black">
                    TOTAL ({confirmation.customer.paymentMethod.toUpperCase()})
                  </span>
                  <span className="font-display-light text-[34px] leading-none">
                    {formatMoney(confirmation.finalTotal)}
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <div className="receipt-barcode" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="min-h-[42px] px-4 border border-dashed border-black bg-white text-black font-cap text-[11px] flex items-center justify-center gap-1.5 hover:bg-black hover:text-white hover:border-solid transition-colors"
                >
                  {copiedOrder ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedOrder ? 'RECEIPT COPIED' : 'COPY ORDER RECEIPT'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseAndReset}
                  className="min-h-[42px] px-4 bg-black text-white font-cap text-[11px] hover:bg-black/85 transition-colors"
                >
                  CONTINUE BROWSING
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            /* Empty Bag State */
            <div className="py-16 text-center space-y-3">
              <div className="font-display-light text-[28px] leading-none">YOUR BAG IS EMPTY</div>
              <p className="text-[14px] text-[#6f6f6f] max-w-[320px] mx-auto">
                Click any mobile brand in the 3D carousel ring to compare first-hand and certified
                second-hand prices and add a device.
              </p>
              <button type="button" onClick={handleCloseAndReset} className="redial-pill mt-2">
                RETURN TO BRANDS
              </button>
            </div>
          ) : (
            /* Active Checkout View */
            <div className="space-y-6">
              {/* Itemized List with 1st-hand vs 2nd-hand Pricing */}
              <div className="space-y-3">
                <div className="font-cap text-[11px] text-[#6f6f6f]">
                  SELECTED SECOND-HAND DEVICES
                </div>
                {items.map((item) => {
                  const link = buildPurchaseLink(
                    typeof window !== 'undefined' && window.location.origin !== 'null'
                      ? window.location.origin
                      : 'https://redial.store',
                    item.brandId,
                    item.model.id,
                    item.storageCapacity,
                    item.gradeId
                  );

                  return (
                    <div
                      key={item.key}
                      className="border border-black/15 p-3 flex items-center gap-3 bg-[#fafafa]"
                    >
                      <img
                        src={item.model.imageUrl}
                        alt={item.model.name}
                        referrerPolicy="no-referrer"
                        className="w-14 h-16 object-cover bg-[#ececec] border border-black/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-cap text-[10px] text-[#6f6f6f]">{item.brandName}</div>
                        <div className="font-cap text-[12px] text-black truncate">
                          {item.model.name}
                        </div>
                        <div className="text-[12px] text-[#6f6f6f]">
                          {item.storageCapacity} · Grade {item.gradeId}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5">
                          <button
                            type="button"
                            onClick={() => onCopyLink(link)}
                            className="text-[11px] underline text-[#6f6f6f] hover:text-black bg-transparent border-0 p-0"
                          >
                            Copy purchase link
                          </button>
                        </div>
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1.5 tabular-nums">
                        <div>
                          <div className="text-[11px] text-[#6f6f6f] line-through leading-3">
                            {formatMoney(item.firstHandPrice * item.quantity)}
                          </div>
                          <div className="text-[15px] italic text-black leading-5">
                            {formatMoney(item.secondHandPrice * item.quantity)}
                          </div>
                        </div>

                        {mode === 'bag' && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.key, -1)}
                              aria-label={`Decrease quantity of ${item.model.name}`}
                              className="w-6 h-6 border border-black/30 bg-white flex items-center justify-center hover:bg-black hover:text-white"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center font-cap text-[11px]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.key, 1)}
                              aria-label={`Increase quantity of ${item.model.name}`}
                              className="w-6 h-6 border border-black/30 bg-white flex items-center justify-center hover:bg-black hover:text-white"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.key)}
                              aria-label={`Remove ${item.model.name} from bag`}
                              className="w-6 h-6 ml-1 border border-black/20 bg-white flex items-center justify-center text-[#6f6f6f] hover:text-black hover:border-black"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Price & Savings Breakdown */}
              <div className="border-t border-b border-dashed border-black/35 py-3.5 space-y-1.5 text-[13px] tabular-nums">
                <div className="flex justify-between text-[#6f6f6f]">
                  <span className="font-cap text-[11px]">1ST-HAND RETAIL TOTAL</span>
                  <span className="line-through">{formatMoney(totals.firstHandTotal)}</span>
                </div>
                <div className="flex justify-between text-black">
                  <span className="font-cap text-[11px]">2ND-HAND SUBTOTAL</span>
                  <span>{formatMoney(totals.secondHandSubtotal)}</span>
                </div>
                {totals.bundleDiscount > 0 && (
                  <div className="flex justify-between text-black">
                    <span className="font-cap text-[11px]">MULTI-DEVICE BUNDLE (−5%)</span>
                    <span>−{formatMoney(totals.bundleDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-black">
                  <span className="font-cap text-[11px]">TOTAL SAVINGS VS NEW</span>
                  <span className="italic">
                    −{formatMoney(totals.totalSavingsVsNew)} ({totals.totalSavingsPercent}% OFF)
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-black/15">
                  <span className="font-cap text-[12px] text-black">
                    ORDER TOTAL (FREE INSURED SHIPPING)
                  </span>
                  <span className="font-display-light text-[34px] leading-none">
                    {formatMoney(totals.finalTotal)}
                  </span>
                </div>
              </div>

              {/* Validated Order Now Delivery & Payment Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                <div className="font-cap text-[11px] text-black">
                  DELIVERY & PAYMENT DETAILS
                </div>

                <div>
                  <label htmlFor="order-fullname" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                    FULL NAME
                  </label>
                  <input
                    id="order-fullname"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Alex Mercer"
                    className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                  />
                  {errors.fullName && (
                    <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="order-email" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                      EMAIL FOR RECEIPT & IMEI
                    </label>
                    <input
                      id="order-email"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="alex@example.com"
                      className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                    />
                    {errors.email && (
                      <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                        {errors.email}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="order-phone" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                      PHONE NUMBER
                    </label>
                    <input
                      id="order-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+1 555 019 4820"
                      className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                    />
                    {errors.phone && (
                      <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                        {errors.phone}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="order-address" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                    STREET ADDRESS
                  </label>
                  <input
                    id="order-address"
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="742 Evergreen Ave, Apt 4B"
                    className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                  />
                  {errors.address && (
                    <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                      {errors.address}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="order-city" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                      CITY
                    </label>
                    <input
                      id="order-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Austin"
                      className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                    />
                    {errors.city && (
                      <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                        {errors.city}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="order-postal" className="block font-cap text-[10px] text-[#6f6f6f] mb-1">
                      POSTAL / ZIP CODE
                    </label>
                    <input
                      id="order-postal"
                      type="text"
                      value={form.postalCode}
                      onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                      placeholder="78701"
                      className="w-full h-10 px-3 border border-black/30 bg-white text-[14px] text-black focus:border-black"
                    />
                    {errors.postalCode && (
                      <p className="text-[12px] text-red-700 mt-1 mb-0" role="alert">
                        {errors.postalCode}
                      </p>
                    )}
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div>
                  <div className="font-cap text-[10px] text-[#6f6f6f] mb-1.5">PAYMENT METHOD</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'card', label: 'CARD' },
                        { id: 'upi', label: 'INSTANT PAY' },
                        { id: 'cod', label: 'CASH ON DELIVERY' },
                      ] as const
                    ).map((pm) => {
                      const active = form.paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setForm({ ...form, paymentMethod: pm.id })}
                          className={`min-h-[36px] px-2 font-cap text-[10px] border transition-colors ${
                            active
                              ? 'bg-black text-white border-black'
                              : 'bg-white text-black border-dashed border-black/50 hover:border-solid hover:border-black'
                          }`}
                        >
                          {pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {submitError && (
                  <p
                    className="text-[12px] text-red-700 bg-red-50 border border-red-200 px-3 py-2 mb-0"
                    role="alert"
                  >
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="group w-full min-h-[48px] px-5 bg-black text-white font-cap text-[12px] flex items-center justify-between hover:bg-black/88 disabled:opacity-60 disabled:cursor-not-allowed transition-colors mt-2"
                >
                  <span>
                    {submitting
                      ? 'PROCESSING ORDER…'
                      : `CONFIRM & PLACE ORDER · ${formatMoney(totals.finalTotal)}`}
                  </span>
                  <span
                    className="transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
