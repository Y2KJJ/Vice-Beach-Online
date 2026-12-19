import { useEffect, useState } from 'react';
import { Crown, DollarSign, RefreshCw, Shield, ShieldOff, X } from 'lucide-react';
import type { PlayerProfile } from '../game/constants';

interface ModPlayerRow {
  id: number;
  username: string;
  cash: number;
  isMod: boolean;
  isOwner: boolean;
  online: boolean;
  lobbyId: number | null;
}

interface ModMenuModalProps {
  open: boolean;
  profile: PlayerProfile;
  onClose: () => void;
  onApi: <T>(url: string, method?: string, body?: unknown) => Promise<T>;
  onProfileUpdate: (prof: PlayerProfile) => void;
  onToast: (msg: string) => void;
}

const CASH_PRESETS = [1000, 5000, 25000, 100000, 1000000];

export function ModMenuModal({
  open,
  profile,
  onClose,
  onApi,
  onProfileUpdate,
  onToast,
}: ModMenuModalProps) {
  const [players, setPlayers] = useState<ModPlayerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [customAmount, setCustomAmount] = useState('10000');
  const [search, setSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadPlayers = async () => {
    setLoading(true);
    try {
      const res = await onApi<{ players: ModPlayerRow[] }>('/api/mod/players');
      setPlayers(res.players);
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && profile.isMod) {
      setStatusMsg(null);
      void loadPlayers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profile.isMod]);

  if (!open || !profile.isMod) return null;

  const giveCash = async (amount: number, userId?: number, label?: string) => {
    if (busy) return;
    const clean = Math.floor(Number(amount));
    if (!Number.isFinite(clean) || clean < 1 || clean > 10_000_000) {
      setStatusMsg({ kind: 'err', text: 'Enter an amount between $1 and $10,000,000.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onApi<{
        profile?: PlayerProfile | null;
        targetUsername: string;
        targetCash: number;
        players: ModPlayerRow[];
      }>('/api/mod/give-cash', 'POST', { amount: clean, userId: userId ?? profile.id });
      if (res.profile) onProfileUpdate(res.profile);
      setPlayers(res.players);
      const msg = `Gave $${clean.toLocaleString()} to ${label || res.targetUsername} ($${res.targetCash.toLocaleString()})`;
      setStatusMsg({ kind: 'ok', text: msg });
      onToast(msg);
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const toggleMod = async (p: ModPlayerRow) => {
    if (busy || p.isOwner) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onApi<{ targetUsername: string; isMod: boolean; players: ModPlayerRow[] }>(
        '/api/mod/set-mod',
        'POST',
        { userId: p.id, isMod: !p.isMod }
      );
      setPlayers(res.players);
      const msg = res.isMod
        ? `Granted Moderator to ${res.targetUsername}`
        : `Removed Moderator from ${res.targetUsername}`;
      setStatusMsg({ kind: 'ok', text: msg });
      onToast(msg);
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const filtered = players.filter((p) =>
    p.username.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
      <div className="w-full max-w-xl rounded-2xl border border-amber-500/60 bg-[#12101f] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white leading-tight">Moderator Menu</h2>
              <p className="text-[11px] text-amber-300/90">
                {profile.username} · Cash ${profile.cash.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadPlayers()}
              disabled={loading}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-50"
              aria-label="Refresh players"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              aria-label="Close mod menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`px-3 py-2 rounded-lg text-xs font-medium border ${
              statusMsg.kind === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Give Myself Cash */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <DollarSign className="w-4 h-4" />
            Give Myself Cash
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CASH_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={busy}
                onClick={() => void giveCash(amt, profile.id, 'yourself')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white tabular-nums"
              >
                +${amt.toLocaleString()}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void giveCash(Number(customAmount), profile.id, 'yourself');
            }}
            className="flex gap-2"
          >
            <input
              type="number"
              min={1}
              max={10000000}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              placeholder="Custom amount..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold text-slate-950"
            >
              Give Cash
            </button>
          </form>
        </div>

        {/* Manage Players & Moderators */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              Players & Moderator Permissions ({players.length})
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search username..."
              className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="max-h-56 overflow-y-auto pr-1 space-y-1.5">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.online ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    <span className="text-xs font-semibold text-white truncate">{p.username}</span>
                    {p.isOwner && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/50">
                        OWNER
                      </span>
                    )}
                    {!p.isOwner && p.isMod && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/50">
                        MOD
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    ${p.cash.toLocaleString()}
                    {p.online && p.lobbyId ? ` · Lobby ${p.lobbyId}` : ' · Offline'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void giveCash(Number(customAmount) || 10000, p.id, p.username)}
                    className="px-2 py-1 rounded-md bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-[11px] font-semibold text-white tabular-nums"
                  >
                    +${Math.min(10_000_000, Math.max(1, Math.floor(Number(customAmount) || 10000))).toLocaleString()}
                  </button>
                  {!p.isOwner && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleMod(p)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold disabled:opacity-50 ${
                        p.isMod
                          ? 'bg-rose-900/80 hover:bg-rose-800 text-rose-200 border border-rose-700/60'
                          : 'bg-amber-600/90 hover:bg-amber-500 text-slate-950'
                      }`}
                    >
                      {p.isMod ? <ShieldOff className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                      {p.isMod ? 'Remove Mod' : 'Make Mod'}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-4">No players found.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
