// Cart and checkout. The email and name typed here are sent with the order and are not kept anywhere.
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/app/context/AppContext';
import { OrderReceipt, submitOrder } from '@/app/lib/api';

export default function CartPage() {
  const router = useRouter();
  const { ready, cart, setQuantity, removeFromCart, clearCart, total } = useApp();
  // Always starts empty: the customer types their email for every order. It is sent with the order and never kept.
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<OrderReceipt | null>(null);

  const complete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const receipt = await submitOrder(email.trim(), name.trim(), cart.map((l) => ({ id: l.id, quantity: l.quantity })));
      clearCart();
      setEmail('');
      setName('');
      setDone(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete your order. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const piCount = done ? done.items.filter((i) => i.unit_price === null).length : 0;

  return (
    <div className="bg-blue-400 min-h-screen">
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white p-3 shadow-md">
        <div className="flex items-center justify-center h-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/DRNOSlogo.png" alt="Dr. No's Comics and Games SuperStore Logo" className="h-12" />
        </div>
      </header>

      <main className="p-5 max-w-md mx-auto space-y-4 mt-2 pb-12">
        {done ? (
          <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3 text-center">
            <h2 className="text-2xl font-bold text-[#1b2a4a]">Order complete</h2>
            <p className="text-slate-700 text-sm">
              Reference: <span className="font-bold">{done.reference}</span>
            </p>
            <p className="text-slate-700 text-sm">
              {done.receipt_sent
                ? 'We emailed you a copy. Keep it: it is your record of this order.'
                : 'The shop received your order, but we could not email you a copy. Please save the reference above.'}
            </p>
            <p className="text-slate-700 text-sm">
              Items with a price total <span className="font-bold">${done.total.toFixed(2)}</span>
              {piCount > 0 && ` (plus ${piCount} PI ${piCount === 1 ? 'item' : 'items'}, price confirmed by the shop)`}. There
              is no payment in the app: Dr. No&apos;s will contact you by email.
            </p>
            <p className="text-slate-500 text-xs">We do not keep your email or your order. Enter your email again next time.</p>
            <button onClick={() => router.push('/mainMenu')} className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700">
              Keep Shopping
            </button>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-[#1b2a4a] text-center">Your Cart</h2>

            {ready && cart.length === 0 && <p className="text-white text-center font-semibold">Your cart is empty.</p>}

            {cart.map((line) => (
              <div key={line.id} className="bg-white rounded-2xl p-3 shadow-sm space-y-1">
                <p className="text-[#1b2a4a] text-sm font-semibold break-words">{line.title}</p>
                <p className="text-emerald-600 text-sm font-bold">${line.price.toFixed(2)}</p>
                <div className="flex items-center gap-2">
                  <button aria-label="Decrease quantity" onClick={() => setQuantity(line.id, line.quantity - 1)} className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold">−</button>
                  <span className="text-sm w-6 text-center text-slate-800">{line.quantity}</span>
                  <button aria-label="Increase quantity" onClick={() => setQuantity(line.id, line.quantity + 1)} className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold">+</button>
                  <button onClick={() => removeFromCart(line.id)} className="ml-auto text-xs text-red-600 font-semibold underline">Remove</button>
                </div>
              </div>
            ))}

            {cart.length > 0 && (
              <form onSubmit={complete} className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex justify-between text-[#1b2a4a] font-bold">
                  <span>Total</span>
                  <span>${total.toFixed(2)}</span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="email" className="block text-xs font-semibold text-[#1b2a4a]">Your email (required)</label>
                  <input id="email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
                    className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" placeholder="name@email.com" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="name" className="block text-xs font-semibold text-[#1b2a4a]">Your name (optional)</label>
                  <input id="name" type="text" maxLength={100} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)}
                    className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" placeholder="Your name" />
                </div>
                <p className="text-xs text-slate-500">
                  We email your order to the shop and a copy to you. Your email and order are not saved on our server.
                </p>

                {error && (
                  <p role="alert" className="text-sm font-semibold text-red-800 bg-red-100 border border-red-300 rounded-md p-2">{error}</p>
                )}

                <button type="submit" disabled={busy} className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700 disabled:opacity-60">
                  {busy ? 'Placing your order...' : 'Complete Order'}
                </button>
              </form>
            )}

            <button onClick={() => router.push('/mainMenu')} className="text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition">
              ← Back to Menu
            </button>
          </>
        )}
      </main>
    </div>
  );
}
