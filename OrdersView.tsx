import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  PackageCheck,
  Phone,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { useStore } from '../lib/storeContext';
import { formatINR } from '../lib/defaults';
import type { Order, OrderStatus, PaymentStatus } from '../types';

interface OrdersViewProps {
  recentOrderNumber: string | null;
  onBrowseCatalog: () => void;
}

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Order Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'delivered', label: 'Delivered' },
];

function getStepIndex(status: OrderStatus): number {
  return STEPS.findIndex((s) => s.key === status);
}

function formatDate(ts: Order['createdAt']): string {
  if (!ts) return 'Just now';
  if (ts instanceof Date) return ts.toLocaleString('en-IN');
  if (typeof ts === 'object' && 'seconds' in ts) {
    return new Date(ts.seconds * 1000).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Recent';
}

function paymentLabel(status: PaymentStatus): { text: string; tone: string } {
  switch (status) {
    case 'verified':
      return { text: 'UPI Payment Verified', tone: 'text-emerald-400' };
    case 'pending_verification':
      return { text: 'Pending Admin Verification', tone: 'text-amber-400' };
    case 'rejected':
      return { text: 'Payment Verification Failed', tone: 'text-rose-400' };
    default:
      return { text: 'Cash on Delivery (Pay at Site)', tone: 'text-zinc-300' };
  }
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  recentOrderNumber,
  onBrowseCatalog,
}) => {
  const { user, signIn, orders, settings, cancelMyOrder, resubmitUpiRef } = useStore();
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [newRef, setNewRef] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-2xl bg-[#131318] border border-white/10 p-8 text-center space-y-4">
          <PackageCheck className="w-10 h-10 text-violet-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">
            Order History &amp; Live Tracking
          </h1>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Sign in with the Google account you used at checkout to view your saved orders,
            payment verification status, and truck dispatch updates.
          </p>
          <button
            type="button"
            onClick={() => signIn()}
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const handleResubmit = async (orderId: string) => {
    setMsg('');
    setBusyId(orderId);
    try {
      await resubmitUpiRef(orderId, newRef);
      setEditingOrderId(null);
      setNewRef('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Unable to update UTR reference.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await cancelMyOrder(orderId);
    } finally {
      setBusyId(null);
    }
  };

  const cleanPhone = settings.contactNumber.replace(/\D/g, '');
  const cleanWa = settings.whatsappNumber.replace(/\D/g, '');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            My Orders &amp; Tracking
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Live order updates synced directly from {settings.storeName}.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseCatalog}
          className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#131318] hover:bg-[#1c1c24] border border-white/10 text-sm font-medium text-white self-start sm:self-auto"
        >
          Browse Catalog
        </button>
      </div>

      {recentOrderNumber && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-white">
              Order {recentOrderNumber} Placed Successfully
            </p>
            <p className="text-zinc-300 mt-0.5">
              Your order is saved permanently. Track live acceptance, payment verification, and
              dispatch status below.
            </p>
          </div>
        </div>
      )}

      {msg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
          {msg}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="rounded-2xl bg-[#131318] border border-white/10 p-10 text-center space-y-3">
          <Clock className="w-8 h-8 text-zinc-500 mx-auto" />
          <p className="text-base font-medium text-white">No orders placed yet</p>
          <p className="text-sm text-zinc-400">
            Your construction material orders and delivery receipts will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const stepIdx = getStepIndex(order.orderStatus);
            const isTerminalNegative =
              order.orderStatus === 'rejected' || order.orderStatus === 'cancelled';
            const payMeta = paymentLabel(order.paymentStatus);
            const waOrderHref = `https://wa.me/${
              cleanWa.length === 10 ? `91${cleanWa}` : cleanWa
            }?text=${encodeURIComponent(
              `Hello ${settings.storeName}, checking status of Order ${order.orderNumber}.`
            )}`;

            return (
              <article
                key={order.id}
                className="rounded-2xl bg-[#131318] border border-white/10 p-5 sm:p-6 space-y-5"
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="font-mono tabular-nums text-base sm:text-lg font-bold text-white">
                        {order.orderNumber}
                      </h2>
                      <span className="text-xs text-zinc-400">
                        · {formatDate(order.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                      Deliver to: {order.deliveryAddress} ({order.landmark})
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="font-mono tabular-nums text-lg font-bold text-violet-300">
                      {formatINR(order.totalAmount)}
                    </p>
                    <p className={`text-xs font-medium mt-0.5 ${payMeta.tone}`}>
                      {payMeta.text}
                    </p>
                  </div>
                </div>

                {/* Order Status Progress */}
                {isTerminalNegative ? (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 flex items-center gap-3 text-sm text-rose-200">
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    <div>
                      <p className="font-semibold capitalize">Order {order.orderStatus}</p>
                      {order.adminNote && (
                        <p className="text-xs text-rose-300 mt-0.5">Note: {order.adminNote}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {STEPS.map((st, idx) => {
                      const active = idx <= stepIdx;
                      return (
                        <div key={st.key} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              active ? 'bg-violet-500' : 'bg-white/10'
                            }`}
                          />
                          <p
                            className={`text-[11px] sm:text-xs font-medium ${
                              active ? 'text-white' : 'text-zinc-500'
                            }`}
                          >
                            {st.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items List */}
                <div className="space-y-2 text-sm">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}-${idx}`}
                      className="flex items-center justify-between gap-4 text-zinc-300"
                    >
                      <span className="truncate">
                        {item.name} ({item.quantity} × {formatINR(item.price)} {item.unit})
                      </span>
                      <span className="font-mono tabular-nums text-white shrink-0">
                        {formatINR(item.subtotal)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-xs text-zinc-400 pt-2 border-t border-white/5">
                    <span>
                      Delivery Charge
                      {order.distanceKm && order.distanceKm > 0
                        ? ` (${order.distanceKm} km)`
                        : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {order.deliveryCharge === 0 ? 'Free' : formatINR(order.deliveryCharge)}
                    </span>
                  </div>
                </div>

                {/* UPI Reference & Verification Details */}
                {order.paymentMethod === 'UPI_QR' && (
                  <div className="rounded-xl bg-[#09090B] border border-white/10 p-3.5 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-zinc-400">
                        Submitted UPI UTR:{' '}
                        <strong className="font-mono text-white">{order.upiRefNumber}</strong>
                      </span>
                      {order.orderStatus === 'pending' &&
                        order.paymentStatus !== 'verified' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOrderId(
                                editingOrderId === order.id ? null : order.id
                              );
                              setNewRef(order.upiRefNumber);
                            }}
                            className="text-violet-400 hover:text-violet-300 font-medium"
                          >
                            Update UTR Ref
                          </button>
                        )}
                    </div>

                    {order.paymentStatus === 'rejected' && (
                      <div className="flex items-center gap-2 text-rose-300">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>
                          UTR reference could not be matched. Update your correct UTR below or
                          call {settings.contactNumber}.
                        </span>
                      </div>
                    )}

                    {editingOrderId === order.id && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={newRef}
                          onChange={(e) => setNewRef(e.target.value)}
                          placeholder="Enter corrected UTR reference"
                          className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#131318] border border-white/15 font-mono text-white"
                        />
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleResubmit(order.id)}
                          className="min-h-[40px] px-4 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium"
                        >
                          Save UTR
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {order.adminNote && !isTerminalNegative && (
                  <p className="text-xs text-violet-300 flex items-center gap-2">
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Yard Update: {order.adminNote}</span>
                  </p>
                )}

                {/* Order Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2.5">
                    <a
                      href={`tel:${cleanPhone.length === 10 ? `+91${cleanPhone}` : cleanPhone}`}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200"
                    >
                      <Phone className="w-3.5 h-3.5 text-violet-400" />
                      <span>Call Yard</span>
                    </a>
                    <a
                      href={waOrderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  {order.orderStatus === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleCancel(order.id)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-medium"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
