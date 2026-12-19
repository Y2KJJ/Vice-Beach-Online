import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Crown } from 'lucide-react';
import { CharacterCreator } from './components/CharacterCreator';
import { GameModals, type ActiveModal } from './components/GameModals';
import { LockpickModal } from './components/LockpickModal';
import { MobileControls } from './components/MobileControls';
import { ModMenuModal } from './components/ModMenuModal';
import {
  type CharacterData,
  type ChatMessage,
  type HeistHudState,
  type InventoryItem,
  type Keybinds,
  type KillFeedItem,
  type LivePlayerState,
  type LobbySummary,
  type POI,
  type PlayerProfile,
  type StoredVehicle,
  type Territory,
  type VehicleState,
} from './game/constants';
import { ViceBeachEngine } from './game/ViceBeachEngine';

type Screen = 'auth' | 'char' | 'lobby' | 'game';

interface ToastItem {
  id: number;
  text: string;
}

const SUNSET_BACKDROP_URL = '/src/assets/images/vice_beach_sunset_1797646167816.jpg';

export default function App() {
  const [screen, setScreen] = useState<Screen>('auth');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginUser, setLoginUser] = useState(() => localStorage.getItem('vbo_last_user') || '');
  const [loginPass, setLoginPass] = useState('');
  const [rememberUsername, setRememberUsername] = useState(true);
  const [regUser, setRegUser] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regPass2, setRegPass2] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [lobbyErr, setLobbyErr] = useState('');

  // Keep auth bearer token strictly in React memory
  const tokenRef = useRef<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const engineRef = useRef<ViceBeachEngine | null>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const chatLogRef = useRef<HTMLDivElement>(null);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [catalog, setCatalog] = useState<Record<string, InventoryItem & { price: number }>>({});
  const [lobbies, setLobbies] = useState<LobbySummary[]>([]);
  const [lobbyId, setLobbyId] = useState<number | null>(null);

  const [graphicsQuality, setGraphicsQuality] = useState<'low' | 'medium' | 'high'>(() => {
    const saved = localStorage.getItem('vbo_gfx');
    return saved === 'low' || saved === 'high' ? saved : 'medium';
  });
  const [controlMode, setControlMode] = useState<'auto' | 'pc' | 'mobile'>('auto');
  const [friendlyFireOff, setFriendlyFireOff] = useState(false);

  const [nearestPoi, setNearestPoi] = useState<POI | null>(null);
  const [vehicleHud, setVehicleHud] = useState<{ id: string | null; speed: number; hp: number }>({
    id: null,
    speed: 0,
    hp: 100,
  });
  const [equippedWeapon, setEquippedWeapon] = useState('glock');
  const [ammoDisplay, setAmmoDisplay] = useState('Glock 15/60');
  const [modal, setModal] = useState<ActiveModal>(null);
  const [modMenuOpen, setModMenuOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [respawnTimer, setRespawnTimer] = useState<number | null>(null);
  const [timeClock, setTimeClock] = useState('07:30');
  const [timePhase, setTimePhase] = useState('Morning');
  const [isAiming, setIsAiming] = useState(false);
  const [shotBloom, setShotBloom] = useState(false);
  const [hitMarker, setHitMarker] = useState(false);
  const [heistHud, setHeistHud] = useState<HeistHudState | null>(null);
  const [lockpickState, setLockpickState] = useState<{ open: boolean; label: string }>({ open: false, label: 'Safe' });
  const [gpsInfo, setGpsInfo] = useState<{ distanceM: number; cardinal: string; streetHint: string } | null>(null);
  const [apartmentHud, setApartmentHud] = useState<{ ownerUserId: number; ownerUsername: string; isOwner: boolean } | null>(null);
  const [apartmentInvite, setApartmentInvite] = useState<{ ownerUserId: number; ownerUsername: string } | null>(null);
  const [inviteUserInput, setInviteUserInput] = useState('');
  const [garageExitOpen, setGarageExitOpen] = useState(false);
  const [garageVehicles, setGarageVehicles] = useState<StoredVehicle[]>([]);

  const isTouchDevice =
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const showMobileControls =
    screen === 'game' && (controlMode === 'mobile' || (controlMode === 'auto' && isTouchDevice));

  const pushToast = useCallback((text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const api = useCallback(async <T,>(url: string, method = 'GET', body?: unknown): Promise<T> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tokenRef.current) headers.Authorization = `Bearer ${tokenRef.current}`;
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data as T;
  }, []);

  const formatWeaponLabel = useCallback((prof: PlayerProfile, wepId: string) => {
    const w =
      prof.inventory.find((i) => i.id === wepId) ||
      prof.inventory.find((i) => i.type === 'gun' || i.type === 'melee');
    if (!w) return 'Fists';
    return w.type === 'gun' ? `${w.name} ${w.ammo ?? 0}/${w.reserve ?? 0}` : w.name;
  }, []);

  // Keep engine synced with profile / modal / settings
  useEffect(() => {
    if (profile) {
      engineRef.current?.setProfile(profile);
      setAmmoDisplay(formatWeaponLabel(profile, equippedWeapon));
    }
  }, [profile, equippedWeapon, formatWeaponLabel]);

  useEffect(() => {
    engineRef.current?.setModalOpen(modal !== null || modMenuOpen || lockpickState.open);
  }, [modal, modMenuOpen, lockpickState.open]);

  useEffect(() => {
    engineRef.current?.setFriendlyFireOff(friendlyFireOff);
  }, [friendlyFireOff]);

  useEffect(() => {
    if (chatLogRef.current) {
      chatLogRef.current.scrollTop = chatLogRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // Connect Socket.IO once authenticated
  const ensureSocket = useCallback(() => {
    if (socketRef.current) return socketRef.current;
    const sock = io({ auth: { token: tokenRef.current } });
    socketRef.current = sock;

    sock.on('lobby_counts', (list: LobbySummary[]) => setLobbies(list));
    sock.on('join_error', (msg: string) => {
      setLobbyErr(msg);
      pushToast(msg);
    });
    sock.on('toast', (msg: string) => pushToast(msg));
    sock.on('profile_sync', (prof: PlayerProfile) => setProfile(prof));

    sock.on(
      'lobby_joined',
      (data: {
        lobbyId: number;
        self: LivePlayerState;
        players: LivePlayerState[];
        vehicles: VehicleState[];
        territories: Territory[];
        weather: string;
        timeOfDay: number;
      }) => {
        setLobbyId(data.lobbyId);
        setLobbyErr('');
        setModal(null);
        setScreen('game');
        pushToast(`Joined Lobby ${data.lobbyId}.`);

        // Defer engine bootstrap until canvasMountRef is mounted
        window.requestAnimationFrame(() => {
          const mount = canvasMountRef.current;
          if (!mount) return;
          engineRef.current?.dispose();
          const eng = new ViceBeachEngine({
            container: mount,
            socket: sock,
            profile: {
              id: data.self.userId,
              username: data.self.username,
              cash: data.self.cash,
              health: data.self.health,
              armor: data.self.armor,
              x: data.self.x,
              y: data.self.y,
              z: data.self.z,
              character: data.self.character,
              inventory: data.self.inventory,
              keybinds: profile?.keybinds || {
                forward: 'KeyW',
                backward: 'KeyS',
                left: 'KeyA',
                right: 'KeyD',
                jump: 'Space',
                sprint: 'ShiftLeft',
                crouch: 'ControlLeft',
                vehicle: 'KeyF',
                interact: 'KeyE',
                wheel: 'Tab',
                map: 'KeyM',
                inventory: 'KeyI',
                camera: 'KeyC',
                reload: 'KeyR',
              },
              mobileLayout: profile?.mobileLayout || { scale: 1, opacity: 0.85, offsetY: 0 },
              gang: data.self.gang,
            },
            graphicsQuality,
            callbacks: {
              onNearestPoi: (p) => setNearestPoi(p),
              onVehicleChange: (id, speed, hp) => setVehicleHud({ id, speed, hp }),
              onToast: pushToast,
              onWeaponAmmoChange: (_wId, ammo, reserve) => {
                setAmmoDisplay((prev) => `${prev.split(' ')[0]} ${ammo}/${reserve}`);
              },
              onOpenModalRequest: (type) => {
                if (type === 'chat') chatInputRef.current?.focus();
                else if (type === 'pause') setModal((cur) => (cur ? null : { type: 'pause' }));
                else setModal({ type });
              },
              onStartRobbery: (poi) => setModal({ type: 'robbery', poi }),
              onOpenCharCreator: () => setScreen('char'),
              onOpenShop: (poi) => setModal({ type: 'shop', poi }),
              onOpenDealership: () => setModal({ type: 'dealer' }),
              onTimeUpdate: (clock, phase) => {
                setTimeClock(clock);
                setTimePhase(phase);
              },
              onAimChange: (aim) => setIsAiming(aim),
              onShotFired: () => {
                setShotBloom(true);
                window.setTimeout(() => setShotBloom(false), 110);
              },
              onHitMarker: () => {
                setHitMarker(true);
                window.setTimeout(() => setHitMarker(false), 160);
              },
              onHeistHud: (hud) => setHeistHud(hud),
              onOpenLockpick: (label) => setLockpickState({ open: true, label }),
              onGpsUpdate: (info) => setGpsInfo(info),
              onApartmentHud: (info) => setApartmentHud(info),
              onApartmentExitPrompt: () => {
                void api<{ garage: StoredVehicle[] }>('/api/garage')
                  .then((d) => {
                    setGarageVehicles(d.garage || []);
                    setGarageExitOpen(true);
                  })
                  .catch(() => {
                    setGarageVehicles([]);
                    setGarageExitOpen(true);
                  });
              },
              onStoreGarageVehicle: (v) => {
                void api<{ stored: { colorName: string; subtype: string }; garage: StoredVehicle[] }>(
                  '/api/garage/store',
                  'POST',
                  {
                    vehicleId: v.id,
                    cat: v.cat,
                    subtype: v.subtype,
                    color: v.color,
                    maxSpeed: v.maxSpeed,
                    accel: v.accel,
                    handling: v.handling,
                    hp: v.hp,
                    maxHp: v.maxHp,
                  }
                )
                  .then((res) => {
                    engineRef.current?.removeVehicle(v.id);
                    setGarageVehicles(res.garage || []);
                    pushToast(`Stored ${res.stored.colorName} ${res.stored.subtype} in your Safehouse Garage!`);
                  })
                  .catch((err) => {
                    pushToast((err as Error).message || 'Could not store vehicle.');
                  });
              },
            },
          });
          eng.setMinimapCanvas(minimapRef.current);
          eng.applySpawn(data.self.x, data.self.y, data.self.z);
          eng.setTerritories(data.territories || []);
          eng.applyWorldEnv(data.timeOfDay, data.weather);
          data.players.forEach((p) => {
            if (p.id !== sock.id) eng.addRemotePlayer(p);
          });
          data.vehicles.forEach((v) => eng.syncVehicle(v));
          engineRef.current = eng;
        });
      }
    );

    sock.on('player_joined', (p: LivePlayerState) => {
      if (p.id !== sock.id) engineRef.current?.addRemotePlayer(p);
    });
    sock.on('player_left', ({ id }: { id: string }) => {
      engineRef.current?.removeRemotePlayer(id);
    });
    sock.on('player_moved', (d) => engineRef.current?.moveRemotePlayer(d));
    sock.on('player_updated', (d) => {
      if (d.id === sock.id && d.health !== undefined) {
        setProfile((prev) => (prev ? { ...prev, health: d.health } : prev));
      } else {
        engineRef.current?.updateRemotePlayer(d);
      }
    });
    sock.on('vehicle_state', (v: VehicleState) => engineRef.current?.syncVehicle(v));
    sock.on('vehicle_removed', ({ id }: { id: string }) => engineRef.current?.removeVehicle(id));
    sock.on('apartment_entered', (info: { ownerUserId: number; ownerUsername: string; isOwner: boolean }) => {
      engineRef.current?.onApartmentEntered(info);
    });
    sock.on('apartment_invite_received', (inv: { ownerUserId: number; ownerUsername: string }) => {
      setApartmentInvite(inv);
    });
    sock.on('territories_updated', (list: Territory[]) => engineRef.current?.setTerritories(list));
    sock.on('world_env', ({ timeOfDay, weather }: { timeOfDay: number; weather: string }) => {
      engineRef.current?.applyWorldEnv(timeOfDay, weather);
    });
    sock.on('heist_enter_result', (d: { ok: boolean; error?: string }) => {
      engineRef.current?.onHeistEnterResult(d.ok, d.error);
    });
    sock.on('heist_bag_sync', (d: { bagCash: number }) => {
      engineRef.current?.onHeistBagSync(d.bagCash);
    });
    sock.on('heist_c4_planted', (d: { ok: boolean; error?: string }) => {
      engineRef.current?.onC4Planted(d.ok, d.error);
    });
    sock.on('combat_fx', (d) => {
      if (d.attackerId !== sock.id) {
        engineRef.current?.spawnTracer(d.origin, d.dir, true, d.weapon);
      }
    });
    sock.on('player_damaged', (d: { id: string; health: number; armor: number }) => {
      if (d.id === sock.id) {
        setProfile((prev) => (prev ? { ...prev, health: d.health, armor: d.armor } : prev));
        if (d.health <= 0) {
          setRespawnTimer(5);
          const iv = window.setInterval(() => {
            setRespawnTimer((cur) => {
              if (cur === null || cur <= 1) {
                window.clearInterval(iv);
                return null;
              }
              return cur - 1;
            });
          }, 1000);
        }
      }
    });
    sock.on('player_respawned', (d: { id: string; x: number; y: number; z: number; health: number }) => {
      if (d.id === sock.id) {
        setRespawnTimer(null);
        setProfile((prev) => (prev ? { ...prev, health: d.health } : prev));
        engineRef.current?.applySpawn(d.x, d.y, d.z);
      } else {
        engineRef.current?.moveRemotePlayer({ id: d.id, x: d.x, y: d.y, z: d.z, rotY: 0 });
      }
    });
    sock.on('kill_feed', (item: { killer: string; victim: string; weapon: string }) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setKillFeed((prev) => [{ id, ...item }, ...prev].slice(0, 5));
      window.setTimeout(() => {
        setKillFeed((prev) => prev.filter((k) => k.id !== id));
      }, 6000);
    });
    sock.on('chat_message', (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev.slice(-40), msg]);
    });

    return sock;
  }, [graphicsQuality, profile?.keybinds, profile?.mobileLayout, pushToast]);

  // Attach minimap canvas whenever entering game screen
  useEffect(() => {
    if (screen === 'game' && minimapRef.current) {
      engineRef.current?.setMinimapCanvas(minimapRef.current);
    }
  }, [screen]);

  // Dispose on app unmount
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      socketRef.current?.disconnect();
    };
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    try {
      const res = await api<{
        token: string;
        profile: PlayerProfile;
        lobbies: LobbySummary[];
        catalog: Record<string, InventoryItem & { price: number }>;
      }>('/api/login', 'POST', { username: loginUser, password: loginPass });
      tokenRef.current = res.token;
      if (rememberUsername) localStorage.setItem('vbo_last_user', res.profile.username);
      else localStorage.removeItem('vbo_last_user');
      setProfile(res.profile);
      setLobbies(res.lobbies);
      setCatalog(res.catalog);
      setScreen(res.profile.character.customized ? 'lobby' : 'char');
      ensureSocket();
    } catch (err) {
      setAuthErr((err as Error).message);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    try {
      const res = await api<{
        token: string;
        profile: PlayerProfile;
        lobbies: LobbySummary[];
        catalog: Record<string, InventoryItem & { price: number }>;
      }>('/api/register', 'POST', {
        username: regUser,
        password: regPass,
        confirmPassword: regPass2,
      });
      tokenRef.current = res.token;
      localStorage.setItem('vbo_last_user', res.profile.username);
      setProfile(res.profile);
      setLobbies(res.lobbies);
      setCatalog(res.catalog);
      setScreen('char');
      ensureSocket();
    } catch (err) {
      setAuthErr((err as Error).message);
    }
  };

  const handleSaveCharacter = async (char: CharacterData) => {
    const res = await api<{ profile: PlayerProfile }>('/api/character', 'POST', { character: char });
    setProfile(res.profile);
    if (engineRef.current && lobbyId) {
      setScreen('game');
      pushToast('Appearance updated.');
    } else {
      const lb = await api<{ lobbies: LobbySummary[] }>('/api/lobbies');
      setLobbies(lb.lobbies);
      setScreen('lobby');
    }
  };

  const handleBuyGear = async (gearId: string) => {
    try {
      const res = await api<{ profile: PlayerProfile; purchased?: { name: string } }>(
        '/api/gear/buy',
        'POST',
        { gearId }
      );
      setProfile(res.profile);
      engineRef.current?.setProfile(res.profile);
      if (res.purchased?.name) {
        pushToast(`Bought ${res.purchased.name}!`);
      }
      return { ok: true, profile: res.profile };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  };

  const handleJoinLobby = (opts: { mode?: string; preferredLobby?: number; friendId?: number }) => {
    setLobbyErr('');
    ensureSocket().emit('join_lobby', opts);
  };

  const handleLeaveLobby = () => {
    socketRef.current?.emit('leave_lobby');
    engineRef.current?.dispose();
    engineRef.current = null;
    setLobbyId(null);
    setModal(null);
    setModMenuOpen(false);
    setHeistHud(null);
    setLockpickState({ open: false, label: 'Safe' });
    setVehicleHud({ id: null, speed: 0, hp: 100 });
    setScreen('lobby');
  };

  const handleSignOut = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    engineRef.current?.dispose();
    engineRef.current = null;
    tokenRef.current = null;
    setProfile(null);
    setLobbyId(null);
    setModal(null);
    setModMenuOpen(false);
    setHeistHud(null);
    setLockpickState({ open: false, label: 'Safe' });
    setLoginPass('');
    setScreen('auth');
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (text && socketRef.current) {
      socketRef.current.emit('chat_message', { text });
    }
    setChatInput('');
    chatInputRef.current?.blur();
  };

  const healsCount = profile?.inventory.find((i) => i.id === 'zombix')?.qty ?? 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0a14] text-slate-100">
      {/* Toasts */}
      <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="rounded-lg border border-cyan-500/60 bg-[#0e0c1a]/95 px-4 py-2 text-xs font-semibold text-white shadow-lg"
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* AUTH SCREEN */}
      {screen === 'auth' && (
        <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#0b0a14]">
          <img
            src={SUNSET_BACKDROP_URL}
            alt="Vice Beach oceanfront skyline at sunset"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0a14] via-[#0b0a14]/60 to-[#0b0a14]/40" />
          <div className="relative w-full max-w-md rounded-2xl border border-slate-700/70 bg-[#12101f]/95 p-7 shadow-2xl">
            <h1 className="font-display text-3xl font-bold tracking-tight text-center text-white">
              Vice Beach Online
            </h1>
            <p className="text-xs text-slate-400 text-center mt-1 mb-6">
              3D open-world multiplayer sandbox · 4 lobbies · PC & mobile
            </p>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-900 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthErr('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  authTab === 'login' ? 'bg-pink-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setAuthErr('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  authTab === 'register' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {authTab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
                  <input
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    autoComplete="username"
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-pink-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                  <input
                    type="password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    autoComplete="current-password"
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-pink-500 focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberUsername}
                    onChange={(e) => setRememberUsername(e.target.checked)}
                    className="accent-pink-500"
                  />
                  Remember username
                </label>
                {authErr && <p className="text-xs text-rose-400">{authErr}</p>}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white transition-colors"
                >
                  Sign In
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Username (3-16 characters)
                  </label>
                  <input
                    value={regUser}
                    onChange={(e) => setRegUser(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Password (min 6 characters)
                  </label>
                  <input
                    type="password"
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    value={regPass2}
                    onChange={(e) => setRegPass2(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                {authErr && <p className="text-xs text-rose-400">{authErr}</p>}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold text-white transition-colors"
                >
                  Create Account
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CHARACTER CREATOR */}
      {screen === 'char' && profile && (
        <CharacterCreator
          initial={profile.character}
          cash={profile.cash}
          armor={profile.armor}
          ownedGear={profile.ownedGear || []}
          onBuyGear={handleBuyGear}
          onSave={handleSaveCharacter}
          onCancel={profile.character.customized ? () => setScreen(lobbyId ? 'game' : 'lobby') : undefined}
        />
      )}

      {/* LOBBY SCREEN */}
      {screen === 'lobby' && profile && (
        <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-[#0b0a14]">
          <img
            src={SUNSET_BACKDROP_URL}
            alt="Vice Beach twilight coastline"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0a14] via-[#0b0a14]/70 to-[#0b0a14]/50" />
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-700/70 bg-[#12101f]/95 p-7 shadow-2xl space-y-5">
            <div className="text-center">
              <h1 className="font-display text-3xl font-bold text-white">Vice Beach Online</h1>
              <p className="text-xs text-cyan-400 mt-1 tabular-nums">
                {profile.username} · Cash ${profile.cash}
              </p>
            </div>

            <div className="space-y-2">
              {lobbies.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{l.name}</div>
                    <div
                      className={`text-xs tabular-nums ${
                        l.players >= l.maxPlayers ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {l.players}/{l.maxPlayers} players
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={l.players >= l.maxPlayers}
                    onClick={() => handleJoinLobby({ preferredLobby: l.id })}
                    className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-pink-600 disabled:opacity-40 text-xs font-semibold text-white transition-colors"
                  >
                    Join
                  </button>
                </div>
              ))}
            </div>

            {lobbyErr && <p className="text-xs text-rose-400 text-center">{lobbyErr}</p>}

            <button
              type="button"
              onClick={() => handleJoinLobby({ mode: 'auto' })}
              className="w-full py-3 rounded-xl bg-pink-600 hover:bg-pink-500 text-sm font-semibold text-white transition-colors"
            >
              Play (Auto-Join Available Lobby)
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setModal({ type: 'friends' })}
                className="py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
              >
                Join Friend
              </button>
              <button
                type="button"
                onClick={() => setScreen('char')}
                className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Customize
              </button>
            </div>
            {profile.isMod && (
              <button
                type="button"
                onClick={() => setModMenuOpen(true)}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 flex items-center justify-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                Mod Menu
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2 rounded-lg border border-slate-800 hover:bg-slate-900 text-xs font-medium text-slate-400"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* 3D WORLD VIEWPORT (isolated ref container) */}
      <div
        ref={canvasMountRef}
        className={`fixed inset-0 z-0 ${screen === 'game' ? 'block' : 'hidden'}`}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* IN-GAME HUD */}
      {screen === 'game' && profile && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Top-left kill feed */}
          <div className="fixed top-3 left-3 flex flex-col gap-1">
            {killFeed.map((kf) => (
              <div
                key={kf.id}
                className="rounded-md bg-[#0b0a14]/80 border border-slate-800 px-2.5 py-1 text-xs text-slate-200"
              >
                <span className="font-semibold text-pink-400">{kf.killer}</span> [{kf.weapon}] {kf.victim}
              </div>
            ))}
          </div>

          {/* Chat box */}
          <div className="fixed top-20 left-3 w-64 pointer-events-auto hidden sm:block">
            <div
              ref={chatLogRef}
              className="max-h-28 overflow-y-auto rounded-t-lg bg-[#0b0a14]/70 border border-slate-800/80 px-2.5 py-2 text-xs space-y-1"
            >
              {chatMessages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  {m.gang && (
                    <span className="font-semibold mr-1" style={{ color: m.gangColor }}>
                      {m.gang}
                    </span>
                  )}
                  <span className="font-semibold text-white">{m.sender}: </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="flex">
              <input
                ref={chatInputRef}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Press Enter to chat..."
                maxLength={160}
                className="flex-1 rounded-bl-lg border border-t-0 border-slate-800/80 bg-[#0b0a14]/85 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                className="rounded-br-lg bg-cyan-600 hover:bg-cyan-500 px-2.5 text-xs font-semibold text-white"
              >
                Send
              </button>
            </form>
          </div>

          {/* Top-right compact player stats */}
          <div className="fixed top-3 right-3 w-52 rounded-xl border border-slate-700/70 bg-[#0b0a14]/85 px-3.5 py-2.5 text-right pointer-events-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModal({ type: 'pause' })}
                  className="text-[11px] font-medium text-slate-400 hover:text-white underline-offset-2 hover:underline"
                >
                  Menu (Esc)
                </button>
                {profile.isMod && (
                  <button
                    type="button"
                    onClick={() => setModMenuOpen(true)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    MOD
                  </button>
                )}
              </div>
              <div className="text-xs font-semibold text-cyan-400 truncate">
                {profile.username}
                {profile.gang ? ` [${profile.gang.name}]` : ''}
              </div>
            </div>
            <div className="font-display text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
              ${profile.cash}
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden mt-1.5">
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${Math.max(0, profile.health)}%` }}
              />
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden mt-1">
              <div
                className="h-full bg-sky-400 transition-all duration-150"
                style={{ width: `${Math.max(0, profile.armor)}%` }}
              />
            </div>
            <div className="text-xs font-semibold text-amber-300 tabular-nums mt-1.5">{ammoDisplay}</div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              Zombix {healsCount} · Lobby {lobbyId ?? 1}
            </div>
            <div className="text-[11px] text-amber-200/90 tabular-nums mt-0.5">
              {timeClock} · {timePhase}
            </div>
          </div>

          {/* GPS Navigation Readout above Minimap */}
          {gpsInfo && !heistHud && (
            <button
              type="button"
              onClick={() => engineRef.current?.setWaypoint(null)}
              className="fixed bottom-41 left-3 w-36 rounded-lg border border-amber-400/80 bg-[#0b0a14]/90 px-2.5 py-1 text-left pointer-events-auto shadow-md"
              title="Click to clear GPS"
            >
              <div className="text-[10px] font-bold text-amber-300 tracking-wide uppercase">
                GPS · {gpsInfo.cardinal} · {gpsInfo.distanceM}m
              </div>
              <div className="text-[10px] text-slate-300 truncate">{gpsInfo.streetHint}</div>
            </button>
          )}

          {/* Minimap */}
          <button
            type="button"
            onClick={() => setModal({ type: 'map' })}
            className="fixed bottom-3 left-3 w-36 h-36 rounded-full border-2 border-cyan-400/80 overflow-hidden bg-[#09111f] pointer-events-auto shadow-lg"
            aria-label="Open full map"
          >
            <canvas ref={minimapRef} width={160} height={160} className="w-full h-full" />
          </button>

          {/* Bottom-center quiet key hint (PC) */}
          {!showMobileControls && (
            <div className="fixed bottom-3 left-1/2 -translate-x-1/2 rounded-lg bg-[#0b0a14]/75 border border-slate-800/80 px-3 py-1 text-[11px] text-slate-300 whitespace-nowrap">
              Click to aim · WASD move · F vehicle · E interact · Tab wheel · M map · I bag · C camera
            </div>
          )}

          {/* Vehicle Speedometer */}
          {vehicleHud.id && (
            <div className="fixed bottom-3 right-3 rounded-xl border border-slate-700/70 bg-[#0b0a14]/85 px-4 py-2 text-right">
              <div className="font-mono text-2xl font-bold text-white tabular-nums">
                {vehicleHud.speed} <span className="text-xs text-slate-400">km/h</span>
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">Hull {vehicleHud.hp}%</div>
            </div>
          )}

          {/* Dynamic Crosshair with ADS tightening, recoil bloom & hit-marker */}
          {!vehicleHud.id && !modal && (
            <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
              <div
                className="relative transition-transform duration-75"
                style={{
                  width: isAiming ? 20 : shotBloom ? 36 : 28,
                  height: isAiming ? 20 : shotBloom ? 36 : 28,
                }}
              >
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-white/90" />
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-white/90" />
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-white/90" />
                <span className="absolute right-0 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-white/90" />
                <span className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full ${isAiming ? 'bg-cyan-400' : 'bg-white'}`} />
              </div>
              {hitMarker && (
                <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-rose-400 text-xl font-bold leading-none select-none">
                  ×
                </div>
              )}
            </div>
          )}

          {/* Contextual Interact Prompt (Outdoor) */}
          {nearestPoi && !heistHud && !modal && (
            <div className="fixed bottom-20 left-1/2 -translate-x-1/2 rounded-lg border border-cyan-400/80 bg-[#0b0a14]/90 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap">
              {['bank', 'gas', 'jewelry', 'museum', 'weapons', 'clothing', 'barber', 'hospital', 'police', 'restaurant'].includes(nearestPoi.type)
                ? `Push door to enter · ${nearestPoi.name}`
                : `Press E / USE · ${nearestPoi.name}`}
            </div>
          )}

          {/* INTERIOR HEIST STATUS BAR */}
          {heistHud && (
            <div className="fixed top-3 left-1/2 -translate-x-1/2 rounded-xl border border-amber-400/70 bg-[#0b0a14]/92 px-4 py-2 flex items-center gap-4 text-xs shadow-xl">
              <div>
                <div className="font-display font-bold text-white text-sm leading-tight">{heistHud.poiName}</div>
                <div className="text-[10px] text-amber-300">
                  {heistHud.poiType === 'bank'
                    ? heistHud.tellerStatus === 'panicked'
                      ? 'Tellers panicked — grab cash!'
                      : 'Aim gun at tellers'
                    : 'Grab cash & exit'}
                </div>
              </div>
              <div className="border-l border-slate-700 pl-3 text-right">
                <div className="text-[10px] text-slate-400 uppercase">Duffel Bag</div>
                <div className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  ${heistHud.bagCash.toLocaleString()}
                </div>
              </div>
              {heistHud.poiType === 'bank' && (
                <div className="border-l border-slate-700 pl-3 text-right">
                  <div className="text-[10px] text-slate-400 uppercase">C4</div>
                  <div className={`font-mono text-sm font-bold tabular-nums ${heistHud.c4Count >= 2 ? 'text-cyan-300' : 'text-rose-400'}`}>
                    {heistHud.c4Count}
                  </div>
                </div>
              )}
              {heistHud.c4Timer !== null && heistHud.c4Timer > 0 && (
                <div className="border-l border-rose-500/70 pl-3 text-right">
                  <div className="text-[10px] text-rose-300 uppercase font-bold">Blast In</div>
                  <div className="font-mono text-sm font-bold text-rose-400 tabular-nums">
                    {heistHud.c4Timer.toFixed(1)}s
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BIG TAPPABLE HEIST ACTION BUTTON */}
          {heistHud && heistHud.actionPrompt && !heistHud.tackled && !lockpickState.open && !modal && (
            <button
              type="button"
              onClick={() => engineRef.current?.triggerHeistAction()}
              className={`fixed bottom-20 left-1/2 -translate-x-1/2 pointer-events-auto rounded-xl px-6 py-3 text-sm font-bold text-white shadow-xl border transition-transform active:scale-95 whitespace-nowrap ${
                heistHud.actionKind === 'exit'
                  ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300'
                  : heistHud.actionKind === 'plant_c4'
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-300'
                    : heistHud.actionKind === 'lockpick'
                      ? 'bg-amber-600 hover:bg-amber-500 border-amber-300'
                      : heistHud.actionKind === 'loot_vault' || heistHud.actionKind === 'grab_cash'
                        ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-300'
                        : 'bg-slate-800/95 border-slate-500'
              }`}
            >
              {heistHud.actionKind === 'threaten' || heistHud.actionKind === null
                ? heistHud.actionPrompt
                : `[E] ${heistHud.actionPrompt}`}
            </button>
          )}

          {/* TACKLED! SPAM SPACE OR TAP TO BREAK FREE */}
          {heistHud?.tackled && (
            <div className="fixed inset-x-0 bottom-24 flex flex-col items-center gap-3 pointer-events-auto px-4 z-30">
              <div className="w-full max-w-sm rounded-2xl border-2 border-rose-500 bg-[#1a0910]/95 p-4 text-center shadow-2xl space-y-3">
                <div className="font-display text-lg font-bold text-rose-400">
                  TACKLED BY GUARD!
                </div>
                <div className="h-3.5 w-full rounded-full bg-slate-900 overflow-hidden border border-rose-500/50">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${heistHud.tackleProgress}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.tapBreakFree()}
                  className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-base font-extrabold text-white tracking-wide transition-transform"
                >
                  SPAM [SPACE] / TAP TO BREAK FREE!
                </button>
              </div>
            </div>
          )}

          {/* Mobile Controls */}
          {showMobileControls && (
            <MobileControls
              engineRef={engineRef}
              inVehicle={!!vehicleHud.id}
              scale={profile.mobileLayout.scale}
              opacity={profile.mobileLayout.opacity}
              onOpenModal={(type) => setModal({ type })}
            />
          )}
        </div>
      )}

      {/* MODALS (also usable from lobby for Join Friend) */}
      {profile && (
        <GameModals
          modal={modal}
          profile={profile}
          catalog={catalog}
          engineRef={engineRef}
          graphicsQuality={graphicsQuality}
          controlMode={controlMode}
          friendlyFireOff={friendlyFireOff}
          onClose={() => setModal(null)}
          onOpen={setModal}
          onApi={api}
          onToast={pushToast}
          onProfileUpdate={setProfile}
          onSelectWeapon={(id) => {
            setEquippedWeapon(id);
            engineRef.current?.setEquippedWeapon(id);
          }}
          onUseItem={(id) => socketRef.current?.emit('use_item', { itemId: id })}
          onBuyVehicle={(vehicleCatalogId) =>
            socketRef.current?.emit('spawn_dealership_vehicle', { vehicleCatalogId })
          }
          onRobberyFinish={(businessId, success) => {
            setModal(null);
            socketRef.current?.emit('robbery_complete', { businessId, success });
          }}
          onJoinFriend={(friendId) => {
            setModal(null);
            handleJoinLobby({ mode: 'friend', friendId });
          }}
          onLeaveLobby={handleLeaveLobby}
          onSaveSettings={async (s) => {
            setGraphicsQuality(s.graphicsQuality);
            localStorage.setItem('vbo_gfx', s.graphicsQuality);
            setControlMode(s.controlMode);
            setFriendlyFireOff(s.friendlyFireOff);
            const nextLayout = { ...profile.mobileLayout, scale: s.mobileScale };
            const nextProfile: PlayerProfile = {
              ...profile,
              keybinds: s.keybinds,
              mobileLayout: nextLayout,
            };
            setProfile(nextProfile);
            await api('/api/settings', 'POST', {
              keybinds: s.keybinds,
              mobileLayout: nextLayout,
            });
            pushToast('Settings saved.');
          }}
        />
      )}

      {/* MODERATOR MENU (Strictly rendered only for Y2KJJ & promoted moderators) */}
      {profile?.isMod && (
        <ModMenuModal
          open={modMenuOpen}
          profile={profile}
          onClose={() => setModMenuOpen(false)}
          onApi={api}
          onProfileUpdate={setProfile}
          onToast={pushToast}
        />
      )}

      {/* SAFEHOUSE APARTMENT PASSIVE HUD */}
      {screen === 'game' && apartmentHud && !modal && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-violet-500/60 bg-[#141028]/92 px-4 py-2 shadow-xl backdrop-blur-sm">
          <div className="flex items-center gap-2 pr-2 border-r border-slate-700/80">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <div className="leading-tight">
              <div className="text-xs font-bold text-white">
                {apartmentHud.isOwner ? 'Your Safehouse' : `${apartmentHud.ownerUsername}'s Safehouse`}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                Passive Zone · Invite-Only
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setScreen('char')}
            className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold text-white transition-colors"
          >
            Wardrobe / Gear
          </button>
          {apartmentHud.isOwner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = inviteUserInput.trim();
                if (!name) return;
                socketRef.current?.emit('apartment_invite', { username: name });
                setInviteUserInput('');
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={inviteUserInput}
                onChange={(e) => setInviteUserInput(e.target.value)}
                placeholder="Invite username..."
                className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-[11px] font-semibold text-white transition-colors"
              >
                Invite
              </button>
            </form>
          )}
        </div>
      )}

      {/* INCOMING SAFEHOUSE INVITE BANNER */}
      {apartmentInvite && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-sm rounded-2xl border border-violet-400/80 bg-[#15112c]/95 p-4 shadow-2xl space-y-3">
          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">Safehouse Invite</div>
            <div className="text-sm font-semibold text-white mt-0.5">
              {apartmentInvite.ownerUsername} invited you inside their apartment
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                socketRef.current?.emit('apartment_respond', {
                  ownerUserId: apartmentInvite.ownerUserId,
                  accept: true,
                });
                setApartmentInvite(null);
              }}
              className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => {
                socketRef.current?.emit('apartment_respond', {
                  ownerUserId: apartmentInvite.ownerUserId,
                  accept: false,
                });
                setApartmentInvite(null);
              }}
              className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* EXIT SAFEHOUSE GARAGE POPUP */}
      {garageExitOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-violet-500/70 bg-[#131025] p-6 shadow-2xl space-y-4">
            <div className="text-center">
              <h2 className="font-display text-xl font-bold text-white">Take a car from your garage?</h2>
              <p className="text-xs text-slate-400 mt-1">
                Pull a stored vehicle out beside your Safehouse, or exit on foot.
              </p>
            </div>
            {garageVehicles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4 text-center text-xs text-slate-400">
                Your garage is empty. Drive any stolen or owned car into the <span className="text-violet-300 font-semibold">GARAGE</span> bay beside your Safehouse to store it!
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {garageVehicles.map((gv) => (
                  <button
                    key={gv.id}
                    type="button"
                    onClick={() => {
                      void api<{ vehicle: VehicleState | null; colorName: string; subtype: string; garage: StoredVehicle[] }>(
                        '/api/garage/spawn',
                        'POST',
                        { id: gv.id }
                      )
                        .then((res) => {
                          setGarageVehicles(res.garage || []);
                          setGarageExitOpen(false);
                          if (res.vehicle) engineRef.current?.syncVehicle(res.vehicle);
                          pushToast(`Brought out your ${res.colorName} ${res.subtype}!`);
                        })
                        .catch((err) => {
                          pushToast((err as Error).message || 'Could not retrieve vehicle.');
                        });
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900/80 hover:border-violet-400 hover:bg-slate-800 px-3.5 py-2.5 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: gv.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {gv.colorName} {gv.subtype}
                        </div>
                        <div className="text-[11px] text-slate-400 uppercase">{gv.cat}</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-violet-300 shrink-0">Take Car</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setGarageExitOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-slate-100 transition-colors"
            >
              No, Exit On Foot
            </button>
          </div>
        </div>
      )}

      {/* LOCKPICK SAFE MINIGAME */}
      <LockpickModal
        open={lockpickState.open}
        label={lockpickState.label}
        onSuccess={() => {
          setLockpickState({ open: false, label: 'Safe' });
          engineRef.current?.onLockpickSuccess();
        }}
        onClose={() => setLockpickState({ open: false, label: 'Safe' })}
      />

      {/* DEATH / RESPAWN OVERLAY */}
      {respawnTimer !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="rounded-2xl border border-rose-500/70 bg-[#12101f] px-8 py-6 text-center space-y-2">
            <h2 className="font-display text-3xl font-bold text-rose-500">Wasted</h2>
            <p className="text-sm text-slate-300 tabular-nums">
              Respawning at Vice Beach Hospital in {respawnTimer}s...
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
