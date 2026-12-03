import React, { useEffect, useState } from 'react';
import { Check, LogOut, ShieldCheck, User } from 'lucide-react';
import { useStore } from '../lib/storeContext';

interface AccountViewProps {
  onOpenAdmin: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({ onOpenAdmin }) => {
  const { user, isAdmin, myProfile, signIn, signOut, saveCustomerProfile } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (myProfile) {
      setName(myProfile.name || '');
      setPhone(myProfile.phone || '');
      setAddress(myProfile.address || '');
      setLandmark(myProfile.landmark || '');
    } else if (user) {
      setName(user.displayName || '');
    }
  }, [myProfile, user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="rounded-2xl bg-[#131318] border border-white/10 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center mx-auto text-violet-400">
            <User className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Customer Account</h1>
          <p className="text-sm text-zinc-400">
            Sign in with Google to save your site delivery address, view order history, or
            access Store Owner Admin controls.
          </p>
          <button
            type="button"
            onClick={() => signIn()}
            className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      await saveCustomerProfile({ name, phone, address, landmark });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6 pb-24">
      <div className="rounded-2xl bg-[#131318] border border-white/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-white">
            {user.displayName || 'Customer'}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">{user.email}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Panel</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-sm font-medium whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-[#131318] border border-white/10 p-6 space-y-4"
      >
        <h2 className="font-display text-lg font-semibold text-white">
          Saved Delivery Details
        </h2>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="prof-name">
            Full Name
          </label>
          <input
            id="prof-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="prof-phone">
            Mobile Number
          </label>
          <input
            id="prof-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="prof-addr">
            Site / Delivery Address
          </label>
          <textarea
            id="prof-addr"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Village, Ward, Post Office, District"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5" htmlFor="prof-land">
            Landmark
          </label>
          <input
            id="prof-land"
            type="text"
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="Nearby school, temple, chowk"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        {err && <p className="text-xs text-rose-400">{err}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
        >
          {saved ? (
            <>
              <Check className="w-4 h-4" />
              <span>Profile Saved</span>
            </>
          ) : (
            <span>{saving ? 'Saving...' : 'Save Delivery Profile'}</span>
          )}
        </button>
      </form>
    </div>
  );
};
