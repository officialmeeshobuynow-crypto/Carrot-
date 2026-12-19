/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import type { UserAccount } from '../shared/types.ts';
import { User, KeyRound, Sparkles } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: UserAccount) => void;
  onClose?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess, onClose }) => {
  const [mode, setMode] = useState<'guest' | 'login' | 'register'>('guest');
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [selectedAvatar, setSelectedAvatar] = useState<string>('🥕');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const avatars = ['🥕', '🐰', '🧑‍🌾', '🐹', '🦊', '🌾', '🦁', '🐸'];

  const handleGuestPlay = () => {
    setLoading(true);
    setError('');
    fetch('/api/auth/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customName: username.trim() || undefined }),
    })
      .then(async res => {
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to create guest account');
        }
        return res.json();
      })
      .then(data => {
        onSuccess(data.user);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please provide username and password');
      return;
    }

    setLoading(true);
    setError('');
    const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username.trim(),
        password: password.trim(),
        avatar: selectedAvatar,
      }),
    })
      .then(async res => {
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Authentication failed');
        }
        return res.json();
      })
      .then(data => {
        onSuccess(data.user);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <span className="text-3xl">🥕</span>
            <div>
              <h2 className="text-xl font-game font-bold text-white">Carrot Battle Arena</h2>
              <p className="text-xs text-stone-400">Join the real-time multiplayer arena</p>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-950 rounded-2xl my-4 border border-stone-800">
          <button
            onClick={() => { setMode('guest'); setError(''); }}
            className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              mode === 'guest' ? 'bg-orange-500 text-white font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Quick Guest
          </button>
          <button
            onClick={() => { setMode('login'); setError(''); }}
            className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              mode === 'login' ? 'bg-orange-500 text-white font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Log In
          </button>
          <button
            onClick={() => { setMode('register'); setError(''); }}
            className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              mode === 'register' ? 'bg-orange-500 text-white font-bold' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Register
          </button>
        </div>

        {/* Guest View */}
        {mode === 'guest' ? (
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-stone-300 block mb-1">
                Farmer Nickname (Optional)
              </label>
              <input
                type="text"
                maxLength={18}
                placeholder="e.g. SpeedDig99 (or auto-generate)"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-stone-950 border border-stone-800 rounded-xl text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              onClick={handleGuestPlay}
              disabled={loading}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white font-game font-bold rounded-2xl shadow-lg shadow-orange-950/50 flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
            >
              <Sparkles size={16} />
              <span>{loading ? 'Entering Arena...' : 'INSTANT GUEST PLAY (+150 COINS)'}</span>
            </button>
          </div>
        ) : (
          /* Login & Register Form */
          <form onSubmit={handleAuthSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-semibold text-stone-300 block mb-1">Username</label>
              <input
                type="text"
                required
                maxLength={20}
                placeholder="Your Arena Username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full px-3.5 py-2 bg-stone-950 border border-stone-800 rounded-xl text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-300 block mb-1">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-3.5 py-2 bg-stone-950 border border-stone-800 rounded-xl text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="text-xs font-semibold text-stone-300 block mb-1">Choose Starting Avatar</label>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {avatars.map(av => (
                    <button
                      type="button"
                      key={av}
                      onClick={() => setSelectedAvatar(av)}
                      className={`p-1.5 rounded-xl text-xl cursor-pointer transition-transform ${
                        selectedAvatar === av
                          ? 'bg-orange-500/30 border border-orange-500 scale-110'
                          : 'bg-stone-950 border border-stone-800'
                      }`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 bg-orange-500 hover:bg-orange-400 text-white font-game font-bold rounded-2xl shadow-lg shadow-orange-950/50 flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
            >
              <span>{loading ? 'Processing...' : mode === 'register' ? 'CREATE ACCOUNT' : 'SIGN IN'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
