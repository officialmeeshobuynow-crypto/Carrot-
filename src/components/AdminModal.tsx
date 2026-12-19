/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Sliders,
  AlertTriangle,
  Users,
  Activity,
  FileText,
  Save,
  Lock,
} from 'lucide-react';
import type { GameConfig } from '../shared/types.ts';

interface AdminModalProps {
  onClose: () => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({ onClose }) => {
  const [adminKey, setAdminKey] = useState<string>('CARROT_ADMIN_KEY_SECURE');
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [tab, setTab] = useState<'config' | 'collisions' | 'matches' | 'users' | 'audit'>('config');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Editable configs
  const [rotationSpeedRps, setRotationSpeedRps] = useState<number>(0.22);
  const [centerZoneRadius, setCenterZoneRadius] = useState<number>(5.5);
  const [matchDurationSeconds, setMatchDurationSeconds] = useState<number>(60);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const fetchAdminData = (key: string) => {
    setLoading(true);
    setErrorMsg('');
    fetch('/api/admin/stats', {
      headers: { 'x-admin-key': key },
    })
      .then(async res => {
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Authentication failed');
        }
        return res.json();
      })
      .then(data => {
        setStats(data);
        setAuthenticated(true);
        if (data.currentConfig) {
          setRotationSpeedRps(data.currentConfig.rotationSpeedRps);
          setCenterZoneRadius(data.currentConfig.centerZoneRadius);
          setMatchDurationSeconds(data.currentConfig.matchDurationSeconds);
        }
        setLoading(false);
      })
      .catch(err => {
        setErrorMsg(err.message);
        setLoading(false);
      });
  };

  const handleSaveConfig = () => {
    fetch('/api/admin/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({
        rotationSpeedRps,
        centerZoneRadius,
        matchDurationSeconds,
      }),
    })
      .then(res => res.json())
      .then(() => {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2000);
        fetchAdminData(adminKey);
      });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-stone-900 border border-stone-800 rounded-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-rose-500/10 text-rose-400 rounded-2xl flex items-center justify-center">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-xl font-game font-bold text-white flex items-center gap-2">
                <span>Admin Arena Operations</span>
                <span className="text-[10px] bg-rose-950 text-rose-300 px-2 py-0.5 rounded-full border border-rose-500/30">
                  SECURE
                </span>
              </h2>
              <p className="text-xs text-stone-400">Match surveillance, physics tuning, & dispute review</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close admin dashboard"
            className="w-8 h-8 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Authentication View */}
        {!authenticated ? (
          <div className="py-8 flex flex-col items-center max-w-sm mx-auto text-center">
            <Lock size={36} className="text-stone-500 mb-3" />
            <h3 className="font-bold text-sm text-white mb-1">Enter Admin Authorization Key</h3>
            <p className="text-xs text-stone-400 mb-4">
              Access is restricted to authorized arena administrators.
            </p>
            <input
              type="password"
              value={adminKey}
              onChange={e => setAdminKey(e.target.value)}
              placeholder="Admin Secret Key"
              className="w-full px-4 py-2.5 bg-stone-950 border border-stone-700 rounded-xl text-center text-sm text-white focus:outline-none focus:border-rose-500 mb-3 font-mono"
            />
            {errorMsg && <p className="text-xs text-rose-400 mb-3">{errorMsg}</p>}
            <button
              onClick={() => fetchAdminData(adminKey)}
              disabled={loading}
              className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-500 text-white font-game font-bold text-xs rounded-xl shadow cursor-pointer active:scale-95 transition-transform"
            >
              {loading ? 'Authenticating...' : 'AUTHENTICATE ACCESS'}
            </button>
          </div>
        ) : (
          /* Authenticated Dashboard */
          <div className="flex-1 flex flex-col overflow-hidden mt-3">
            {/* Top Navigation */}
            <div className="grid grid-cols-5 gap-1 p-1 bg-stone-950 rounded-2xl mb-3 border border-stone-800">
              <button
                onClick={() => setTab('config')}
                className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  tab === 'config' ? 'bg-rose-600 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Physics Tuning
              </button>
              <button
                onClick={() => setTab('collisions')}
                className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  tab === 'collisions' ? 'bg-rose-600 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Disputes & Hits
              </button>
              <button
                onClick={() => setTab('matches')}
                className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  tab === 'matches' ? 'bg-rose-600 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Matches
              </button>
              <button
                onClick={() => setTab('users')}
                className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  tab === 'users' ? 'bg-rose-600 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Users
              </button>
              <button
                onClick={() => setTab('audit')}
                className={`py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  tab === 'audit' ? 'bg-rose-600 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Audit Log
              </button>
            </div>

            {/* Tab: Physics & Rules Tuning */}
            {tab === 'config' && (
              <div className="flex-1 overflow-y-auto space-y-4 p-1">
                <div className="p-4 bg-stone-950/60 border border-stone-800 rounded-2xl space-y-4">
                  <h4 className="font-game font-bold text-sm text-stone-200 flex items-center gap-2">
                    <Sliders size={16} className="text-orange-400" />
                    <span>Real-Time Server Physics Configuration</span>
                  </h4>

                  {/* Rotation Speed */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-stone-300 font-medium">Soil Rotation Speed (rev/sec)</span>
                      <span className="font-mono text-orange-400 font-bold">{rotationSpeedRps.toFixed(2)} rps</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.6}
                      step={0.02}
                      value={rotationSpeedRps}
                      onChange={e => setRotationSpeedRps(parseFloat(e.target.value))}
                      className="w-full accent-orange-500"
                    />
                    <span className="text-[10px] text-stone-500">Default: 0.22 rps (approx 1 rotation per 4.5 seconds)</span>
                  </div>

                  {/* Central Collision Danger Zone */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-stone-300 font-medium">Center Collision Danger Radius</span>
                      <span className="font-mono text-rose-400 font-bold">{centerZoneRadius.toFixed(1)} px</span>
                    </div>
                    <input
                      type="range"
                      min={3.0}
                      max={10.0}
                      step={0.5}
                      value={centerZoneRadius}
                      onChange={e => setCenterZoneRadius(parseFloat(e.target.value))}
                      className="w-full accent-rose-500"
                    />
                    <span className="text-[10px] text-stone-500">
                      Center danger radius inside carrot body. Grazing between danger radius and body width remains safe side contact.
                    </span>
                  </div>

                  {/* Match Duration */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-stone-300 font-medium">Standard Match Duration</span>
                      <span className="font-mono text-cyan-400 font-bold">{matchDurationSeconds} seconds</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={120}
                      step={5}
                      value={matchDurationSeconds}
                      onChange={e => setMatchDurationSeconds(parseInt(e.target.value))}
                      className="w-full accent-cyan-500"
                    />
                  </div>

                  <button
                    onClick={handleSaveConfig}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-game font-bold text-xs rounded-xl shadow flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Save size={14} />
                    <span>{saveSuccess ? 'CONFIG BROADCASTED LIVE!' : 'APPLY CONFIG TO LIVE ENGINE'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab: Collision Dispute Review */}
            {tab === 'collisions' && (
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                <span className="text-xs text-stone-400 mb-1 block">
                  Authoritative Collision Events ({stats?.totalCollisions || 0} logged)
                </span>
                {stats?.recentCollisions?.map((col: any) => (
                  <div
                    key={col.id}
                    className="p-3 bg-stone-950/70 border border-stone-800 rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-rose-400">
                        {col.collisionType} ({col.playerSlot})
                      </span>
                      <span className="text-[10px] text-stone-500 font-mono">
                        {new Date(col.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-stone-300 font-mono text-[11px] leading-relaxed">
                      {col.details}
                    </p>
                    <div className="text-[10px] text-stone-500">
                      Match: <span className="font-mono">{col.matchId}</span> | Hit Carrot: <span className="font-mono">{col.hitCarrotId || 'N/A'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tab: Matches */}
            {tab === 'matches' && (
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {stats?.recentMatches?.map((m: any) => (
                  <div
                    key={m.id}
                    className="p-3 bg-stone-950/70 border border-stone-800 rounded-xl text-xs flex justify-between items-center"
                  >
                    <div>
                      <div className="font-bold text-stone-200">
                        {m.mode} {m.roomCode ? `(${m.roomCode})` : ''}
                      </div>
                      <span className="text-[10px] text-stone-400">
                        Winner: {m.winnerUserId} ({m.winReason})
                      </span>
                    </div>
                    <span className="font-mono font-bold text-stone-300 text-sm">
                      {m.finalScoreP1} - {m.finalScoreP2}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Tab: Users */}
            {tab === 'users' && (
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {stats?.usersList?.map((u: any) => (
                  <div
                    key={u.id}
                    className="p-2.5 bg-stone-950/60 border border-stone-800 rounded-xl text-xs flex justify-between items-center"
                  >
                    <div>
                      <span className="font-bold text-white">{u.username}</span>
                      <span className="text-[10px] text-stone-500 block">Role: {u.role}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-amber-400 font-bold">{u.coins} coins</span>
                      <span className="text-[10px] text-stone-400 block">{u.wins} wins / {u.matchesPlayed} games</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tab: Audit */}
            {tab === 'audit' && (
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 font-mono text-[11px]">
                {stats?.auditLogs?.map((log: any) => (
                  <div key={log.id} className="p-2 bg-stone-950 border border-stone-800 rounded-xl">
                    <div className="text-stone-400 font-bold flex justify-between">
                      <span>[{log.action}]</span>
                      <span className="text-stone-600">{new Date(log.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-stone-300 text-[10px] mt-0.5">{log.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
