import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../lib/storeContext';
import { formatINR } from '../lib/defaults';
import type { PaymentMethod } from '../types';
import { ProductVisual } from './ProductVisual';
import { CustomerDistanceEstimator } from './LocationMaps';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  onOrderSuccess: (orderNumber: string) => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  onClose,
  onOrderSuccess,
}) => {
  const {
    user,
    signIn,
    myProfile,
    settings,
    mapsApiKey,
    cart,
    cartSubtotal,
    deliveryEstimate,
    setDeliveryEstimate,
    deliveryFee,
    matchedSlab,
    isFreeByThreshold,
    beyondMaxSlab,
    cartTotal,
    updateCartQty,
    removeFromCart,
    placeOrder,
  } = useStore();

  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [upiRefNumber, setUpiRefNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (myProfile) {
      setCustomerName((prev) => prev || myProfile.name || '');
      setCustomerPhone((prev) => prev || myProfile.phone || '');
      setDeliveryAddress((prev) => prev || myProfile.address || '');
      setLandmark((prev) => prev || myProfile.landmark || '');
    } else if (user?.displayName) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [myProfile, user]);

  useEffect(() => {
    if (!settings.codEnabled && settings.onlineUpiEnabled) {
      setPaymentMethod('UPI_QR');
    } else if (settings.codEnabled && !settings.onlineUpiEnabled) {
      setPaymentMethod('COD');
    }
  }, [settings.codEnabled, settings.onlineUpiEnabled]);

  if (!open) return null;

  const belowMinOrder = cart.length > 0 && cartSubtotal < settings.minOrderAmount;
  const noPaymentModeEnabled = !settings.codEnabled && !settings.onlineUpiEnabled;

  const handleCopyUpi = () => {
    if (!settings.upiId) return;
    navigator.clipboard?.writeText(settings.upiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      try {
        await signIn();
      } catch {
        setErrorMsg('Google sign-in is required to save and track your order.');
      }
      return;
    }

    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[0-9+\-\s]{10,20}$/.test(customerPhone.trim())) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (deliveryAddress.trim().length < 5) {
      setErrorMsg('Please enter the complete delivery address.');
      return;
    }
    if (landmark.trim().length < 2) {
      setErrorMsg('Please enter a nearby landmark for delivery directions.');
      return;
    }
    if (paymentMethod === 'UPI_QR' && upiRefNumber.trim().length < 6) {
      setErrorMsg('Enter your UPI Transaction / UTR Reference Number (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const orderNumber = await placeOrder({
        customerName,
        customerPhone,
        deliveryAddress,
        landmark,
        paymentMethod,
        upiRefNumber,
      });
      setUpiRefNumber('');
      setStep('cart');
      onOrderSuccess(orderNumber);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart and Checkout"
    >
      <div className="w-full max-w-lg bg-[#0d0d12] border-l border-white/10 h-full flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-lg font-bold text-white">
              {step === 'cart' ? `Your Cart (${cart.length})` : 'Checkout & Delivery'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Cart"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-zinc-400">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-base font-medium text-white">Your cart is empty</p>
              <p className="text-sm text-zinc-400">
                Add Sand, Gravel, Cement, Steel, or Bricks from the catalog to get started.
              </p>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.productId}
                    className="rounded-xl bg-[#131318] border border-white/10 p-3.5 flex gap-3.5"
                  >
                    <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#09090B] shrink-0">
                      <ProductVisual
                        imageUrl={item.imageUrl}
                        name={item.name}
                        categoryName="Material"
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">{item.name}</h3>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {formatINR(item.price)} {item.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          aria-label={`Remove ${item.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity - item.minQty)
                            }
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums text-xs sm:text-sm text-white px-2">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity + item.minQty)
                            }
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-white">
                          {formatINR(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Distance & Delivery Charge Preview BEFORE Checkout */}
              <CustomerDistanceEstimator
                mapsApiKey={mapsApiKey}
                settings={settings}
                estimate={deliveryEstimate}
                onUpdateEstimate={setDeliveryEstimate}
                deliveryFee={deliveryFee}
                matchedSlab={matchedSlab}
                isFreeByThreshold={isFreeByThreshold}
                beyondMaxSlab={beyondMaxSlab}
                addressText={deliveryAddress}
                onAddressTextChange={(val) => setDeliveryAddress(val)}
              />

              {settings.freeDeliveryAbove > 0 && cartSubtotal < settings.freeDeliveryAbove && (
                <div className="rounded-xl bg-violet-500/10 border border-violet-500/25 p-3.5 text-xs text-violet-200 flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-violet-400 shrink-0" />
                  <span>
                    Add {formatINR(settings.freeDeliveryAbove - cartSubtotal)} more to unlock free
                    delivery.
                  </span>
                </div>
              )}

              {belowMinOrder && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Minimum order amount is {formatINR(settings.minOrderAmount)}. Please add{' '}
                    {formatINR(settings.minOrderAmount - cartSubtotal)} more.
                  </span>
                </div>
              )}
            </>
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-5">
              {!user && (
                <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 p-4 space-y-3">
                  <p className="text-sm font-medium text-white">
                    Sign in to confirm &amp; track your order
                  </p>
                  <p className="text-xs text-zinc-300">
                    Orders are permanently saved to your account for live status updates and payment
                    verification.
                  </p>
                  <button
                    type="button"
                    onClick={() => signIn()}
                    className="w-full min-h-[44px] rounded-xl bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-200 transition-colors"
                  >
                    Continue with Google
                  </button>
                </div>
              )}

              <div className="space-y-3.5">
                <h3 className="text-sm font-semibold text-white">Delivery Details</h3>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="chk-name">
                    Customer Name *
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    required
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Rajesh Kumar Singh"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#131318] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="chk-phone">
                    Mobile Number *
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    required
                    maxLength={20}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#131318] border border-white/10 text-sm text-white font-mono focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="chk-address">
                    Full Delivery Address *
                  </label>
                  <textarea
                    id="chk-address"
                    required
                    rows={2}
                    maxLength={350}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="House/Plot No, Village/Mohalla, District..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#131318] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="chk-landmark">
                    Nearby Landmark *
                  </label>
                  <input
                    id="chk-landmark"
                    type="text"
                    required
                    maxLength={150}
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Near High School / Main Chowk"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#131318] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                <CustomerDistanceEstimator
                  mapsApiKey={mapsApiKey}
                  settings={settings}
                  estimate={deliveryEstimate}
                  onUpdateEstimate={setDeliveryEstimate}
                  deliveryFee={deliveryFee}
                  matchedSlab={matchedSlab}
                  isFreeByThreshold={isFreeByThreshold}
                  beyondMaxSlab={beyondMaxSlab}
                  addressText={deliveryAddress}
                  onAddressTextChange={(val) => setDeliveryAddress(val)}
                  compact
                />
              </div>

              {/* Payment Method */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <h3 className="text-sm font-semibold text-white">Payment Option</h3>

                {noPaymentModeEnabled ? (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 text-xs text-rose-200">
                    Online and COD payments are currently paused by the store owner. Please call{' '}
                    {settings.contactNumber}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {settings.codEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('COD')}
                        className={`min-h-[52px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                          paymentMethod === 'COD'
                            ? 'bg-violet-600/20 border-violet-500 text-white'
                            : 'bg-[#131318] border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <CreditCard className="w-4 h-4 text-violet-400 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Cash on Delivery</p>
                          <p className="text-[11px] text-zinc-400">Pay at site unloading</p>
                        </div>
                      </button>
                    )}

                    {settings.onlineUpiEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('UPI_QR')}
                        className={`min-h-[52px] px-4 py-3 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                          paymentMethod === 'UPI_QR'
                            ? 'bg-violet-600/20 border-violet-500 text-white'
                            : 'bg-[#131318] border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <QrCode className="w-4 h-4 text-violet-400 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">Online UPI QR</p>
                          <p className="text-[11px] text-zinc-400">Scan &amp; submit UTR</p>
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {/* UPI QR Section */}
                {paymentMethod === 'UPI_QR' && settings.onlineUpiEnabled && (
                  <div className="rounded-2xl bg-[#131318] border border-white/10 p-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Scan &amp; Pay {formatINR(cartTotal)}
                        </p>
                        <p className="text-xs text-zinc-400">
                          Pay directly to {settings.storeName} UPI account
                        </p>
                      </div>
                      <ShieldCheck className="w-5 h-5 text-violet-400 shrink-0" />
                    </div>

                    {settings.upiQrImageData ? (
                      <div className="bg-white rounded-xl p-3 w-52 h-52 mx-auto flex items-center justify-center">
                        <img
                          src={settings.upiQrImageData}
                          alt="PAPA TRADERS UPI QR Code"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[#09090B] border border-white/10 p-4 text-center text-xs text-zinc-400 space-y-1">
                        <QrCode className="w-8 h-8 text-zinc-500 mx-auto mb-1" />
                        <p className="text-zinc-300 font-medium">
                          Store UPI QR code not uploaded yet
                        </p>
                        <p>
                          Use the UPI ID below or contact {settings.contactNumber} before sending
                          payment.
                        </p>
                      </div>
                    )}

                    {settings.upiId && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#09090B] border border-white/10 px-3 py-2">
                        <span className="font-mono text-xs text-zinc-200 truncate">
                          {settings.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300 shrink-0 min-h-[32px] px-2"
                        >
                          {copiedUpi ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy UPI</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    <div>
                      <label
                        className="block text-xs text-zinc-300 font-medium mb-1.5"
                        htmlFor="chk-utr"
                      >
                        UPI Transaction / UTR Reference Number *
                      </label>
                      <input
                        id="chk-utr"
                        type="text"
                        required
                        minLength={6}
                        maxLength={60}
                        value={upiRefNumber}
                        onChange={(e) => setUpiRefNumber(e.target.value)}
                        placeholder="Enter 12-digit UTR / Ref ID after payment"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-violet-500"
                      />
                      <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                        Payment is not auto-confirmed. Our team verifies your UTR reference manually
                        before dispatch.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {cart.length > 0 && (
          <div className="p-5 border-t border-white/10 bg-[#111116] space-y-3.5 shrink-0">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>Material Subtotal</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {formatINR(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>
                  Delivery Charges
                  {deliveryEstimate.distanceKm > 0 ? ` (${deliveryEstimate.distanceKm} km)` : ''}
                </span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {deliveryFee === 0 ? 'Free' : formatINR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-white/10">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums text-violet-300">
                  {formatINR(cartTotal)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                disabled={belowMinOrder}
                onClick={() => setStep('checkout')}
                className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-semibold text-sm transition-colors"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep('cart');
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || noPaymentModeEnabled}
                  className="flex-1 min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-semibold text-sm transition-colors"
                >
                  {submitting
                    ? 'Saving Order...'
                    : user
                    ? `Place Order · ${formatINR(cartTotal)}`
                    : 'Sign in with Google to Order'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
