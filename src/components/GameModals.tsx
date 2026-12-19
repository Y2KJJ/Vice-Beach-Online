import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import {
  DEALERSHIP_CATALOG,
  POIS,
  type InventoryItem,
  type Keybinds,
  type POI,
  type PlayerProfile,
  type Territory,
  type Transaction,
} from '../game/constants';
import { drawRadarMap } from '../game/radar';
import type { ViceBeachEngine } from '../game/ViceBeachEngine';

export type ActiveModal =
  | null
  | { type: 'pause' }
  | { type: 'map' }
  | { type: 'wheel' }
  | { type: 'inventory' }
  | { type: 'shop'; poi: POI }
  | { type: 'dealer' }
  | { type: 'robbery'; poi: POI }
  | { type: 'friends' }
  | { type: 'gang' }
  | { type: 'economy' }
  | { type: 'settings' };

interface FriendsResponse {
  accepted: Array<{ id: number; username: string; online: boolean; lobbyId: number | null }>;
  incoming: Array<{ reqId: number; id: number; username: string }>;
  outgoing: Array<{ reqId: number; id: number; username: string }>;
  blocked: Array<{ id: number; username: string }>;
}

interface GangResponse {
  gang: { id: number; name: string; color: string; emblem: string; role: string } | null;
  members: Array<{ id: number; username: string; role: string; online: boolean; lobbyId: number | null }>;
  invites: Array<{ id: number; name: string; color: string; emblem: string; inviter: string }>;
  territories: Territory[];
}

interface GameModalsProps {
  modal: ActiveModal;
  profile: PlayerProfile;
  catalog: Record<string, InventoryItem & { price: number }>;
  engineRef: { current: ViceBeachEngine | null };
  graphicsQuality: 'low' | 'medium' | 'high';
  controlMode: 'auto' | 'pc' | 'mobile';
  friendlyFireOff: boolean;
  onClose: () => void;
  onOpen: (m: ActiveModal) => void;
  onApi: <T>(url: string, method?: string, body?: unknown) => Promise<T>;
  onToast: (msg: string) => void;
  onProfileUpdate: (p: PlayerProfile) => void;
  onSelectWeapon: (id: string) => void;
  onUseItem: (id: string) => void;
  onBuyVehicle: (vehicleCatalogId: string) => void;
  onRobberyFinish: (businessId: string, success: boolean) => void;
  onJoinFriend: (friendId: number) => void;
  onLeaveLobby: () => void;
  onSaveSettings: (s: {
    graphicsQuality: 'low' | 'medium' | 'high';
    controlMode: 'auto' | 'pc' | 'mobile';
    friendlyFireOff: boolean;
    mobileScale: number;
    keybinds: Keybinds;
  }) => Promise<void>;
}

export function GameModals(props: GameModalsProps) {
  const { modal, profile, catalog, engineRef, onClose, onOpen, onApi, onToast } = props;
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);

  // Friends state
  const [friends, setFriends] = useState<FriendsResponse | null>(null);
  const [friendName, setFriendName] = useState('');
  const [modTarget, setModTarget] = useState('');
  const [modReason, setModReason] = useState('');

  // Gang state
  const [gangData, setGangData] = useState<GangResponse | null>(null);
  const [newGangName, setNewGangName] = useState('');
  const [newGangColor, setNewGangColor] = useState('#ec4899');
  const [newGangEmblem, setNewGangEmblem] = useState('Crown');
  const [gangInviteUser, setGangInviteUser] = useState('');

  // Economy state
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payUser, setPayUser] = useState('');
  const [payAmount, setPayAmount] = useState('');

  // Robbery state
  const [robProgress, setRobProgress] = useState(0);
  const [robTime, setRobTime] = useState(18);

  // Settings draft
  const [setGfx, setSetGfx] = useState(props.graphicsQuality);
  const [setCtrl, setSetCtrl] = useState(props.controlMode);
  const [setFF, setSetFF] = useState(props.friendlyFireOff);
  const [setScale, setSetScale] = useState(profile.mobileLayout.scale);
  const [setKb, setSetKb] = useState<Keybinds>({ ...profile.keybinds });

  const loadFriends = async () => {
    try {
      const data = await onApi<FriendsResponse>('/api/friends');
      setFriends(data);
    } catch (e) {
      onToast((e as Error).message);
    }
  };

  const loadGang = async () => {
    try {
      const data = await onApi<GangResponse>('/api/gang');
      setGangData(data);
    } catch (e) {
      onToast((e as Error).message);
    }
  };

  const loadEconomy = async () => {
    try {
      const data = await onApi<{ transactions: Transaction[] }>('/api/transactions');
      setTransactions(data.transactions);
    } catch (e) {
      onToast((e as Error).message);
    }
  };

  useEffect(() => {
    if (!modal) return;
    if (modal.type === 'friends') void loadFriends();
    if (modal.type === 'gang') void loadGang();
    if (modal.type === 'economy') void loadEconomy();
    if (modal.type === 'settings') {
      setSetGfx(props.graphicsQuality);
      setSetCtrl(props.controlMode);
      setSetFF(props.friendlyFireOff);
      setSetScale(profile.mobileLayout.scale);
      setSetKb({ ...profile.keybinds });
    }
    if (modal.type === 'map' && mapCanvasRef.current && engineRef.current) {
      let active = true;
      const draw = () => {
        if (!active || !mapCanvasRef.current || !engineRef.current) return;
        drawRadarMap({
          canvas: mapCanvasRef.current,
          isMini: false,
          ...engineRef.current.getStateForMap(),
        });
        window.requestAnimationFrame(draw);
      };
      draw();
      return () => {
        active = false;
      };
    }
  }, [modal?.type]);

  useEffect(() => {
    if (modal?.type !== 'robbery') return;
    setRobProgress(0);
    setRobTime(18);
    const id = window.setInterval(() => {
      setRobTime((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          props.onRobberyFinish(modal.poi.id, false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [modal?.type]);

  if (!modal) return null;

  if (modal.type === 'wheel') {
    const weapons = profile.inventory.filter((i) => i.type === 'gun' || i.type === 'melee');
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
        <div className="flex flex-col items-center gap-4">
          <div className="grid grid-cols-2 gap-3">
            {weapons.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  props.onSelectWeapon(w.id);
                  onClose();
                }}
                className="w-40 rounded-xl border border-pink-500/80 bg-[#151226] hover:bg-pink-600 p-4 text-center transition-colors"
              >
                <div className="font-semibold text-sm text-white">{w.name}</div>
                <div className="text-xs text-amber-300 tabular-nums mt-1">
                  {w.type === 'gun' ? `${w.ammo ?? 0}/${w.reserve ?? 0}` : 'Melee'}
                </div>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const handleMapClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvas = mapCanvasRef.current;
    const eng = engineRef.current;
    if (!canvas || !eng) return;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(canvas.width, canvas.height) / 610;
    const wx = ((e.clientX - rect.left) * (canvas.width / rect.width) - (canvas.width / 2 - 28)) / scale;
    const wz = ((e.clientY - rect.top) * (canvas.height / rect.height) - canvas.height / 2) / scale;
    eng.setWaypoint({ x: wx, z: wz });
    drawRadarMap({ canvas, isMini: false, ...eng.getStateForMap() });
    onToast('GPS route updated.');
  };

  const routeToNearestPoi = (type: string, label: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const st = eng.getStateForMap();
    const matches = POIS.filter((p) => p.type === type);
    if (!matches.length) return;
    let best = matches[0];
    let minD = Math.hypot(best.x - st.selfX, best.z - st.selfZ);
    for (const p of matches) {
      const d = Math.hypot(p.x - st.selfX, p.z - st.selfZ);
      if (d < minD) {
        minD = d;
        best = p;
      }
    }
    eng.setWaypoint({ x: best.x, z: best.z });
    onToast(`GPS set to ${best.name} (${Math.round(minD)}m).`);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07060f]/80 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#12101f] p-6 shadow-2xl">
        {/* PAUSE MENU */}
        {modal.type === 'pause' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Pause Menu</h2>
              <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={onClose} className="py-2.5 px-4 rounded-lg bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white">Resume</button>
              <button type="button" onClick={() => onOpen({ type: 'map' })} className="py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold text-white">Full Map</button>
              <button type="button" onClick={() => onOpen({ type: 'inventory' })} className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100">Inventory</button>
              <button type="button" onClick={() => onOpen({ type: 'friends' })} className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100">Friends & Safety</button>
              <button type="button" onClick={() => onOpen({ type: 'gang' })} className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100">Gang & Territories</button>
              <button type="button" onClick={() => onOpen({ type: 'economy' })} className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100">Wallet & P2P Pay</button>
              <button type="button" onClick={() => onOpen({ type: 'settings' })} className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100">Settings & Controls</button>
              <button type="button" onClick={props.onLeaveLobby} className="py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white">Leave Lobby</button>
            </div>
          </div>
        )}

        {/* MAP */}
        {modal.type === 'map' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Vice Beach Map</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <p className="text-xs text-slate-400">
              Click anywhere on the map or pick a destination below for street-grid GPS routing.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['safehouse', 'Safehouse (Home)', 'bg-violet-600/90 hover:bg-violet-500'],
                ['weapons', 'Weapons Store', 'bg-rose-600/85 hover:bg-rose-500'],
                ['bank', 'Nearest Bank', 'bg-emerald-600/85 hover:bg-emerald-500'],
                ['jewelry', 'Jewelry Store', 'bg-sky-600/85 hover:bg-sky-500'],
                ['hospital', 'Hospital', 'bg-red-600/85 hover:bg-red-500'],
                ['dealer', 'Dealership', 'bg-teal-600/85 hover:bg-teal-500'],
                ['mechanic', 'Pay-N-Spray', 'bg-amber-600/85 hover:bg-amber-500'],
                ['clothing', 'Clothing', 'bg-pink-600/85 hover:bg-pink-500'],
              ].map(([t, label, cls]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => routeToNearestPoi(t, label)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold text-white transition-colors ${cls}`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setWaypoint(null);
                  onToast('GPS cleared.');
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                Clear GPS
              </button>
            </div>
            <canvas
              ref={mapCanvasRef}
              width={640}
              height={400}
              onClick={handleMapClick}
              className="w-full h-[380px] rounded-xl border border-slate-700 bg-[#09111f] cursor-crosshair"
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span className="text-violet-300 font-semibold">HOME · Safehouse & Garage</span>
              <span className="text-rose-400 font-semibold">GUNS · Weapons Store</span>
              <span>Solid Color Circle · Claimed Gang Turf</span>
              <span>Dashed Gray Circle · Unclaimed</span>
            </div>
            {(() => {
              const list = engineRef.current?.getStateForMap().territories || [];
              const claimed = list.filter((t) => Boolean(t.owner_gang_name && t.owner_color));
              const unclaimed = list.filter((t) => !t.owner_gang_name || !t.owner_color);
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1.5">
                      Claimed Turf ({claimed.length})
                    </div>
                    {claimed.length === 0 ? (
                      <div className="text-[11px] text-slate-500">No turf claimed in this session yet.</div>
                    ) : (
                      <div className="space-y-1">
                        {claimed.map((t) => (
                          <div key={t.id} className="flex items-center justify-between text-xs gap-2">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                                style={{ backgroundColor: t.owner_color || '#94a3b8' }}
                              />
                              <span className="truncate text-slate-200">{t.name}</span>
                            </span>
                            <span
                              className="text-[10px] font-bold shrink-0 uppercase"
                              style={{ color: t.owner_color || '#cbd5e1' }}
                            >
                              {t.owner_gang_name}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/45 p-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Unclaimed Areas ({unclaimed.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {unclaimed.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            engineRef.current?.setWaypoint({ x: t.x, z: t.z });
                            onToast(`GPS set to ${t.name} (Unclaimed).`);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 transition-colors"
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* INVENTORY */}
        {modal.type === 'inventory' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Inventory</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <div className="space-y-2">
              {profile.inventory.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{item.name}</div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      Qty {item.qty}
                      {item.type === 'gun' ? ` · Ammo ${item.ammo ?? 0}/${item.reserve ?? 0}` : ''}
                    </div>
                  </div>
                  {item.type === 'heal' ? (
                    <button
                      type="button"
                      onClick={() => {
                        props.onUseItem(item.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      Use (+{item.heal ?? 40} HP)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        props.onSelectWeapon(item.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      Equip
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SHOP */}
        {modal.type === 'shop' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">{modal.poi.name}</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <p className="text-sm text-slate-300 tabular-nums">
              Cash: <span className="font-semibold text-emerald-400">${profile.cash}</span>
            </p>
            <div className="space-y-2">
              {Object.values(catalog).map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{it.name}</div>
                    <div className="text-xs text-emerald-400 tabular-nums">${it.price}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await onApi<{ profile: PlayerProfile }>('/api/shop/buy', 'POST', { itemId: it.id });
                        props.onProfileUpdate(r.profile);
                        onToast(`Purchased ${it.name}.`);
                      } catch (e) {
                        onToast((e as Error).message);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white"
                  >
                    Buy
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DEALERSHIP */}
        {modal.type === 'dealer' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Sunshine Motors</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <p className="text-sm text-slate-300 tabular-nums">
              Cash: <span className="font-semibold text-emerald-400">${profile.cash}</span>
            </p>
            <div className="space-y-2">
              {DEALERSHIP_CATALOG.map((car) => (
                <div key={car.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full border border-white/20 shrink-0" style={{ backgroundColor: car.color }} />
                    <div>
                      <div className="text-sm font-semibold text-white">{car.subtype}</div>
                      <div className="text-xs text-slate-400 tabular-nums">
                        {car.cat.toUpperCase()} · HP {car.hp} · ${car.price}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      props.onBuyVehicle(car.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Buy & Spawn
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ROBBERY */}
        {modal.type === 'robbery' && (() => {
          const targetClicks = modal.poi.type === 'gas' ? 8 : 14;
          const taskLabel =
            modal.poi.type === 'bank'
              ? 'Crack the vault lock before security responds.'
              : modal.poi.type === 'jewelry'
                ? 'Clear the display cases while avoiding lasers.'
                : modal.poi.type === 'museum'
                  ? 'Bypass cameras and secure the artifact.'
                  : 'Empty the register before police arrive.';
          const pct = Math.min(100, (robProgress / targetClicks) * 100);
          return (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-pink-400">Heist: {modal.poi.name}</h2>
              <p className="text-sm text-slate-300">{taskLabel}</p>
              <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                <span>Progress: {robProgress}/{targetClicks}</span>
                <span>Time left: {robTime}s</span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-pink-500 transition-all duration-100" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = robProgress + 1;
                    setRobProgress(next);
                    if (next >= targetClicks) props.onRobberyFinish(modal.poi.id, true);
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white"
                >
                  Advance Heist ({robProgress}/{targetClicks})
                </button>
                <button
                  type="button"
                  onClick={() => props.onRobberyFinish(modal.poi.id, false)}
                  className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200"
                >
                  Abort
                </button>
              </div>
            </div>
          );
        })()}

        {/* FRIENDS & SAFETY */}
        {modal.type === 'friends' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Friends & Safety</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <div className="flex gap-2">
              <input
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                placeholder="Username to add..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await onApi('/api/friends/request', 'POST', { username: friendName });
                    setFriendName('');
                    onToast('Friend request sent.');
                    void loadFriends();
                  } catch (e) {
                    onToast((e as Error).message);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold text-white whitespace-nowrap"
              >
                Add Friend
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-400">Friends</h3>
              {friends?.accepted.length ? (
                friends.accepted.map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                    <div className="text-sm">
                      <span className="font-semibold text-white">{f.username}</span>{' '}
                      <span className={f.online ? 'text-emerald-400 text-xs' : 'text-slate-500 text-xs'}>
                        {f.online ? `Online · Lobby ${f.lobbyId}` : 'Offline'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {f.online && (
                        <button
                          type="button"
                          onClick={() => props.onJoinFriend(f.id)}
                          className="px-2.5 py-1 rounded-md bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white"
                        >
                          Join
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await onApi(`/api/friends/${f.id}`, 'DELETE');
                          void loadFriends();
                        }}
                        className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-rose-600 text-xs font-medium text-slate-200"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No friends added yet.</p>
              )}
            </div>

            {friends?.incoming && friends.incoming.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-400">Incoming Requests</h3>
                {friends.incoming.map((r) => (
                  <div key={r.reqId} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                    <span className="text-sm text-white">{r.username}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onApi('/api/friends/respond', 'POST', { reqId: r.reqId, accept: true });
                          void loadFriends();
                        }}
                        className="px-2.5 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onApi('/api/friends/respond', 'POST', { reqId: r.reqId, accept: false });
                          void loadFriends();
                        }}
                        className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-slate-400">Report or Block Player</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={modTarget}
                  onChange={(e) => setModTarget(e.target.value)}
                  placeholder="Player username"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
                <input
                  value={modReason}
                  onChange={(e) => setModReason(e.target.value)}
                  placeholder="Reason (for report)"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onApi('/api/report', 'POST', { username: modTarget, reason: modReason });
                      setModReason('');
                      onToast('Report submitted.');
                    } catch (e) {
                      onToast((e as Error).message);
                    }
                  }}
                  className="flex-1 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                >
                  Report Player
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onApi('/api/block', 'POST', { username: modTarget });
                      onToast('Player blocked.');
                      void loadFriends();
                    } catch (e) {
                      onToast((e as Error).message);
                    }
                  }}
                  className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                >
                  Block Player
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GANG SYSTEM */}
        {modal.type === 'gang' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Gang & Territories</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>

            {gangData?.gang ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-lg font-bold" style={{ color: gangData.gang.color }}>
                      {gangData.gang.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      Emblem: {gangData.gang.emblem} · Role: {gangData.gang.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onApi('/api/gang/leave', 'POST');
                      void loadGang();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                  >
                    Leave Gang
                  </button>
                </div>

                {['Leader', 'Officer'].includes(gangData.gang.role) && (
                  <div className="flex gap-2">
                    <input
                      value={gangInviteUser}
                      onChange={(e) => setGangInviteUser(e.target.value)}
                      placeholder="Invite username..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onApi('/api/gang/invite', 'POST', { username: gangInviteUser });
                          setGangInviteUser('');
                          onToast('Gang invite sent.');
                        } catch (e) {
                          onToast((e as Error).message);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                    >
                      Invite
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  {gangData.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs">
                      <div>
                        <span className="font-semibold text-white">{m.username}</span> · {m.role}{' '}
                        {m.online && <span className="text-emerald-400">· Lobby {m.lobbyId}</span>}
                      </div>
                      {gangData.gang?.role === 'Leader' && m.id !== profile.id && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onApi('/api/gang/member_action', 'POST', { targetUserId: m.id, action: 'promote' });
                              void loadGang();
                            }}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          >
                            Promote
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onApi('/api/gang/member_action', 'POST', { targetUserId: m.id, action: 'kick' });
                              void loadGang();
                            }}
                            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white"
                          >
                            Kick
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-400">Create a Gang</div>
                <div className="flex gap-2">
                  <input
                    value={newGangName}
                    onChange={(e) => setNewGangName(e.target.value)}
                    placeholder="Gang name (3-18 chars)"
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                  <input
                    type="color"
                    value={newGangColor}
                    onChange={(e) => setNewGangColor(e.target.value)}
                    className="w-12 h-10 rounded-lg border border-slate-700 bg-slate-900 p-1 cursor-pointer"
                  />
                  <select
                    value={newGangEmblem}
                    onChange={(e) => setNewGangEmblem(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-sm text-white"
                  >
                    <option value="Crown">Crown</option>
                    <option value="Palm">Palm</option>
                    <option value="Bolt">Bolt</option>
                    <option value="Shield">Shield</option>
                    <option value="Star">Star</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onApi('/api/gang/create', 'POST', {
                        name: newGangName,
                        color: newGangColor,
                        emblem: newGangEmblem,
                      });
                      setNewGangName('');
                      void loadGang();
                    } catch (e) {
                      onToast((e as Error).message);
                    }
                  }}
                  className="w-full py-2.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white"
                >
                  Create Gang
                </button>
              </div>
            )}

            {gangData?.invites && gangData.invites.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-800 pt-3">
                <div className="text-xs font-semibold text-slate-400">Pending Invitations</div>
                {gangData.invites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs">
                    <span className="text-white">
                      {inv.name} · invited by {inv.inviter}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onApi('/api/gang/respond', 'POST', { inviteId: inv.id, accept: true });
                          void loadGang();
                        }}
                        className="px-2.5 py-1 rounded bg-cyan-600 text-white"
                      >
                        Join
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onApi('/api/gang/respond', 'POST', { inviteId: inv.id, accept: false });
                          void loadGang();
                        }}
                        className="px-2.5 py-1 rounded bg-slate-800 text-slate-200"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-800 pt-3 space-y-1">
              <div className="text-xs font-semibold text-slate-400">
                Neighborhood & Street Territories (no stores · max 1 per gang per session)
              </div>
              {gangData?.territories.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-xs py-1">
                  <span className="text-slate-200">{t.name}</span>
                  <span className="font-semibold" style={{ color: t.owner_color || '#94a3b8' }}>
                    {t.owner_gang_name || 'Unclaimed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ECONOMY & P2P PAY */}
        {modal.type === 'economy' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Wallet & Transfers</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>
            <div className="text-2xl font-bold text-emerald-400 tabular-nums">${profile.cash}</div>
            <div className="flex gap-2">
              <input
                value={payUser}
                onChange={(e) => setPayUser(e.target.value)}
                placeholder="Recipient username"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="Amount"
                className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white tabular-nums"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const r = await onApi<{ profile: PlayerProfile }>('/api/pay', 'POST', {
                      username: payUser,
                      amount: Number(payAmount),
                    });
                    props.onProfileUpdate(r.profile);
                    setPayAmount('');
                    onToast('Cash sent.');
                    void loadEconomy();
                  } catch (e) {
                    onToast((e as Error).message);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white whitespace-nowrap"
              >
                Send Cash
              </button>
            </div>

            <div className="border-t border-slate-800 pt-3 max-h-60 overflow-y-auto space-y-1.5">
              <div className="text-xs font-semibold text-slate-400 mb-1">Recent Transactions</div>
              {transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60">
                  <span className="text-slate-300">{t.description}</span>
                  <span className={`font-semibold tabular-nums ${t.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {t.amount >= 0 ? '+' : ''}${t.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {modal.type === 'settings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Settings & Controls</h2>
              <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200">Close</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Graphics Quality</label>
                <select
                  value={setGfx}
                  onChange={(e) => setSetGfx(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                >
                  <option value="low">Low (Best for older phones)</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Control Mode</label>
                <select
                  value={setCtrl}
                  onChange={(e) => setSetCtrl(e.target.value as 'auto' | 'pc' | 'mobile')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                >
                  <option value="auto">Auto-Detect Device</option>
                  <option value="pc">PC Keyboard & Mouse</option>
                  <option value="mobile">Mobile Touch Controls</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1 tabular-nums">
                Mobile Button Size ({setScale.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={setScale}
                onChange={(e) => setSetScale(Number(e.target.value))}
                className="w-full accent-pink-500"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={setFF}
                onChange={(e) => setSetFF(e.target.checked)}
                className="rounded border-slate-600 accent-pink-500"
              />
              Gang friendly fire protection
            </label>

            <div className="border-t border-slate-800 pt-3">
              <div className="text-xs font-semibold text-slate-400 mb-2">PC Keybindings (KeyW, Space, KeyF, KeyE)</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Forward</label>
                  <input
                    value={setKb.forward}
                    onChange={(e) => setSetKb({ ...setKb, forward: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Enter Car</label>
                  <input
                    value={setKb.vehicle}
                    onChange={(e) => setSetKb({ ...setKb, vehicle: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Interact</label>
                  <input
                    value={setKb.interact}
                    onChange={(e) => setSetKb({ ...setKb, interact: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await props.onSaveSettings({
                  graphicsQuality: setGfx,
                  controlMode: setCtrl,
                  friendlyFireOff: setFF,
                  mobileScale: setScale,
                  keybinds: setKb,
                });
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white"
            >
              Save Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
