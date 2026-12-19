import { useEffect, useRef, useState } from 'react';
import { Check, Dices, Lock, Pause, Play, RotateCcw, RotateCw, ShoppingBag, User, ZoomIn } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  GEAR_CATALOG,
  HAIR_COLORS,
  HAIRSTYLES,
  RARITY_STYLES,
  SKIN_COLORS,
  type CharacterData,
  type GearItem,
  type GearSlot,
  type PlayerProfile,
} from '../game/constants';
import { buildCharacterMesh, isSoftwareGl, type CharacterRig } from '../game/models';

interface CharacterCreatorProps {
  initial: CharacterData;
  cash?: number;
  armor?: number;
  ownedGear?: string[];
  onBuyGear?: (gearId: string) => Promise<{ ok: boolean; error?: string; profile?: PlayerProfile }>;
  onSave: (char: CharacterData) => Promise<void>;
  onCancel?: () => void;
}

type CreatorTab = 'body' | 'hair' | 'outfit' | 'gear';

const OUTFIT_COLORS = ['#ec4899', '#06b6d4', '#f8fafc', '#1e293b', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6'];

const GEAR_SECTIONS: Array<{ slot: GearSlot; title: string; noneLabel: string }> = [
  { slot: 'mask', title: 'Masks', noneLabel: 'No Mask' },
  { slot: 'gloves', title: 'Gloves', noneLabel: 'No Gloves' },
  { slot: 'hat', title: 'Hats & Durags', noneLabel: 'No Hat' },
  { slot: 'accessory', title: 'Accessories', noneLabel: 'None' },
];

export function CharacterCreator({
  initial,
  cash = 0,
  armor = 0,
  ownedGear = [],
  onBuyGear,
  onSave,
  onCancel,
}: CharacterCreatorProps) {
  const [draft, setDraft] = useState<CharacterData>({
    ...initial,
    mask: initial.mask || 'none',
    gloves: initial.gloves || 'none',
    outfitStyle: initial.outfitStyle || 'jacket',
  });
  const [tab, setTab] = useState<CreatorTab>('body');
  const [zoom, setZoom] = useState<'full' | 'face'>('full');
  const [autoSpin, setAutoSpin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [shopMsg, setShopMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const ownedSet = new Set(ownedGear);

  const isOwnedValue = (slot: GearSlot, value: string | undefined): boolean => {
    if (!value || value === 'none') return true;
    const item = GEAR_CATALOG.find((g) => g.slot === slot && g.value === value);
    return !item || ownedSet.has(item.id);
  };

  const getSlotValue = (slot: GearSlot): string => {
    if (slot === 'mask') return draft.mask || 'none';
    if (slot === 'gloves') return draft.gloves || 'none';
    if (slot === 'hat') return draft.hat || 'none';
    return draft.accessory || 'none';
  };

  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const charRef = useRef<THREE.Group | null>(null);
  const angleRef = useRef(0.32);
  const zoomRef = useRef<'full' | 'face'>('full');
  const autoSpinRef = useRef(false);
  const renderFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
    renderFnRef.current?.();
  }, [zoom]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const width = mount.clientWidth || 440;
    const height = mount.clientHeight || 440;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#131122');
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.32, 3.6);
    camera.lookAt(0, 1.0, 0);
    cameraRef.current = camera;

    const hemi = new THREE.HemisphereLight('#dbeafe', '#312e47', 0.9);
    const key = new THREE.DirectionalLight('#ffedd5', 1.35);
    key.position.set(2.5, 4.5, 3.5);
    const rim = new THREE.DirectionalLight('#38bdf8', 0.8);
    rim.position.set(-2.5, 2.5, -2.5);
    scene.add(hemi, key, rim);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.06, 0.12, 36),
      new THREE.MeshStandardMaterial({ color: '#1e1b33', roughness: 0.4, metalness: 0.45 })
    );
    plinth.position.y = -0.06;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 0.98, 40),
      new THREE.MeshBasicMaterial({ color: '#06b6d4', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(plinth, ring);

    let rafId = 0;
    let alive = true;
    const draw = () => {
      if (!alive) return;
      const targetY = zoomRef.current === 'face' ? 1.82 : 1.02;
      const targetCamZ = zoomRef.current === 'face' ? 1.45 : 3.55;
      const targetCamY = zoomRef.current === 'face' ? 1.88 : 1.32;
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, 0.25);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 0.25);
      camera.lookAt(0, targetY, 0);
      if (charRef.current) charRef.current.rotation.y = angleRef.current;
      renderer.render(scene, camera);
    };

    const requestDraw = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    };
    renderFnRef.current = requestDraw;

    // Gentle auto-spin timer when enabled (skipped on software WebGL idle spam)
    const spinTimer = window.setInterval(() => {
      if (autoSpinRef.current) {
        angleRef.current += 0.035;
        requestDraw();
      }
    }, 33);

    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      angleRef.current += (e.clientX - lastX) * 0.015;
      lastX = e.clientX;
      requestDraw();
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove);

    const onResize = () => {
      const w = mount.clientWidth || 440;
      const h = mount.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestDraw();
    };
    window.addEventListener('resize', onResize);

    return () => {
      alive = false;
      window.clearInterval(spinTimer);
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
      pmrem.dispose();
      renderer.dispose();
      mount.innerHTML = '';
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (charRef.current) scene.remove(charRef.current);
    const mesh = buildCharacterMesh(draft);
    const rig = mesh.userData as CharacterRig;
    rig.wepMesh.visible = false;
    rig.vestMesh.visible = armor > 0;
    mesh.rotation.y = angleRef.current;
    scene.add(mesh);
    charRef.current = mesh;
    renderFnRef.current?.();
  }, [draft, armor]);

  const rotate = (delta: number) => {
    angleRef.current += delta;
    renderFnRef.current?.();
  };

  const randomize = () => {
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    const ownedChoices = <T extends string>(slot: GearSlot, fallback: T = 'none' as T): T[] => {
      const vals = GEAR_CATALOG.filter((g) => g.slot === slot && ownedSet.has(g.id)).map((g) => g.value as T);
      return [fallback, ...vals];
    };
    setDraft({
      skinColor: pick(SKIN_COLORS),
      height: pick(['short', 'medium', 'tall']),
      build: pick(['skinny', 'average', 'muscular', 'chunky']),
      hairstyle: pick(HAIRSTYLES)[0],
      hairColor: pick(HAIR_COLORS),
      facialHair: pick(['none', 'none', 'stubble', 'goatee', 'full_beard', 'mustache']),
      eyebrows: pick(['thin', 'medium', 'thick']),
      eyeColor: pick(['#3b2417', '#1d4ed8', '#15803d', '#854d0e', '#374151']),
      shirtColor: pick(OUTFIT_COLORS),
      pantsColor: pick(['#0f172a', '#1e293b', '#334155', '#475569', '#1e3a8a', '#78350f']),
      shoesColor: pick(['#f8fafc', '#0f172a', '#ef4444', '#06b6d4', '#facc15']),
      hat: pick(ownedChoices<CharacterData['hat']>('hat')),
      mask: pick(ownedChoices<NonNullable<CharacterData['mask']>>('mask')),
      gloves: pick(ownedChoices<NonNullable<CharacterData['gloves']>>('gloves')),
      accessory: pick(ownedChoices<CharacterData['accessory']>('accessory')),
      outfitStyle: pick(['tee', 'hoodie', 'jacket', 'tank']),
      customized: true,
    });
  };

  const handleBuy = async (item: GearItem) => {
    if (!onBuyGear || buyingId) return;
    setShopMsg(null);
    setBuyingId(item.id);
    try {
      const res = await onBuyGear(item.id);
      if (res.ok) {
        setDraft((prev) => ({ ...prev, [item.slot]: item.value }));
        setShopMsg({ kind: 'ok', text: `Unlocked & equipped ${item.name}!` });
      } else {
        setShopMsg({ kind: 'err', text: res.error || 'Could not complete purchase.' });
      }
    } finally {
      setBuyingId(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanHat = isOwnedValue('hat', draft.hat)
        ? draft.hat
        : isOwnedValue('hat', initial.hat)
          ? initial.hat
          : 'none';
      const cleanMask = isOwnedValue('mask', draft.mask)
        ? draft.mask || 'none'
        : isOwnedValue('mask', initial.mask)
          ? initial.mask || 'none'
          : 'none';
      const cleanGloves = isOwnedValue('gloves', draft.gloves)
        ? draft.gloves || 'none'
        : isOwnedValue('gloves', initial.gloves)
          ? initial.gloves || 'none'
          : 'none';
      const cleanAccessory = isOwnedValue('accessory', draft.accessory)
        ? draft.accessory
        : isOwnedValue('accessory', initial.accessory)
          ? initial.accessory
          : 'none';
      await onSave({
        ...draft,
        hat: cleanHat,
        mask: cleanMask,
        gloves: cleanGloves,
        accessory: cleanAccessory,
        customized: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const update = <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const tabs: Array<{ id: CreatorTab; label: string }> = [
    { id: 'body', label: 'Body' },
    { id: 'hair', label: 'Hair & Face' },
    { id: 'outfit', label: 'Outfit' },
    { id: 'gear', label: 'Gear' },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0a14]/96 p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl border border-slate-700/70 bg-[#12101f] p-5 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 shadow-2xl">
        {/* Left: 3D Turntable (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-50">Character Creator</h2>
              <p className="text-xs text-slate-400">Drag preview to rotate · Switch view to inspect face or full body</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={randomize}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 bg-slate-800 hover:bg-slate-700 rounded-lg whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5" />
                Randomize
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg whitespace-nowrap"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div
            ref={mountRef}
            className="w-full h-[380px] lg:h-[440px] rounded-xl border border-slate-800 overflow-hidden cursor-grab active:cursor-grabbing bg-[#131122]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => rotate(-0.45)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Left
            </button>
            <button
              type="button"
              onClick={() => rotate(0.45)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap"
            >
              Right
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 'full' ? 'face' : 'full'))}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                zoom === 'face' ? 'bg-cyan-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
              }`}
            >
              {zoom === 'face' ? <User className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              {zoom === 'face' ? 'Full Body' : 'Face Zoom'}
            </button>
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                autoSpin ? 'bg-pink-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
              }`}
            >
              {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {autoSpin ? 'Stop Spin' : 'Auto Spin'}
            </button>
          </div>
        </div>

        {/* Right: Categorized Controls (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-900">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setZoom(t.id === 'hair' || t.id === 'gear' ? 'face' : 'full');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    tab === t.id ? 'bg-pink-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-4 min-h-[300px]">
              {tab === 'body' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Skin Tone</label>
                    <div className="flex flex-wrap gap-2.5">
                      {SKIN_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => update('skinColor', c)}
                          className={`w-9 h-9 rounded-full border-2 transition-transform ${
                            draft.skinColor === c ? 'border-cyan-400 scale-110 ring-2 ring-cyan-400/40' : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Skin tone ${c}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Height</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['short', 'medium', 'tall'] as const).map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => update('height', h)}
                          className={`py-2 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                            draft.height === h
                              ? 'bg-cyan-600 border-cyan-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {h}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Body Build</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['skinny', 'average', 'muscular', 'chunky'] as const).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => update('build', b)}
                          className={`py-2 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                            draft.build === b
                              ? 'bg-cyan-600 border-cyan-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {tab === 'hair' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Hairstyle (26 Options)</label>
                    <select
                      value={draft.hairstyle}
                      onChange={(e) => update('hairstyle', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100"
                    >
                      {HAIRSTYLES.map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Hair Color</label>
                    <div className="flex flex-wrap gap-2">
                      {HAIR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => update('hairColor', c)}
                          className={`w-8 h-8 rounded-full border-2 transition-transform ${
                            draft.hairColor === c ? 'border-cyan-400 scale-110 ring-2 ring-cyan-400/40' : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Hair color ${c}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Facial Hair</label>
                      <select
                        value={draft.facialHair}
                        onChange={(e) => update('facialHair', e.target.value as CharacterData['facialHair'])}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                      >
                        <option value="none">None</option>
                        <option value="stubble">Stubble</option>
                        <option value="goatee">Goatee</option>
                        <option value="full_beard">Full Beard</option>
                        <option value="mustache">Mustache</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Eyebrows</label>
                      <select
                        value={draft.eyebrows}
                        onChange={(e) => update('eyebrows', e.target.value as CharacterData['eyebrows'])}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                      >
                        <option value="thin">Thin</option>
                        <option value="medium">Medium</option>
                        <option value="thick">Thick</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Eye Color</label>
                    <select
                      value={draft.eyeColor}
                      onChange={(e) => update('eyeColor', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                    >
                      <option value="#3b2417">Brown</option>
                      <option value="#1d4ed8">Blue</option>
                      <option value="#15803d">Green</option>
                      <option value="#854d0e">Hazel</option>
                      <option value="#374151">Gray</option>
                    </select>
                  </div>
                </>
              )}

              {tab === 'outfit' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Top Style</label>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        ['jacket', 'Open Jacket'],
                        ['hoodie', 'Hoodie'],
                        ['tee', 'T-Shirt'],
                        ['tank', 'Tank Top'],
                      ] as const).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => update('outfitStyle', val)}
                          className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            draft.outfitStyle === val
                              ? 'bg-cyan-600 border-cyan-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">Top Color</label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {OUTFIT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => update('shirtColor', c)}
                          className={`w-7 h-7 rounded-full border-2 ${
                            draft.shirtColor === c ? 'border-cyan-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Top color ${c}`}
                        />
                      ))}
                    </div>
                    <input
                      type="color"
                      value={draft.shirtColor}
                      onChange={(e) => update('shirtColor', e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-700 bg-slate-900 p-1 cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Pants Color</label>
                      <input
                        type="color"
                        value={draft.pantsColor}
                        onChange={(e) => update('pantsColor', e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-700 bg-slate-900 p-1 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Shoes Color</label>
                      <input
                        type="color"
                        value={draft.shoesColor}
                        onChange={(e) => update('shoesColor', e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-700 bg-slate-900 p-1 cursor-pointer"
                      />
                    </div>
                  </div>
                </>
              )}

              {tab === 'gear' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tabular-nums">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Cash: ${cash.toLocaleString()}
                    </div>
                    <span className="text-[11px] text-slate-400">Click to preview · Buy to keep</span>
                  </div>

                  {shopMsg && (
                    <div
                      className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                        shopMsg.kind === 'ok'
                          ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                          : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
                      }`}
                    >
                      {shopMsg.text}
                    </div>
                  )}

                  {((draft.hat || '').startsWith('durag_') || draft.mask === 'ski_mask') && (
                    <p className="text-[11px] text-cyan-300/90 px-1">
                      Fitted buzz cut applied automatically under durags & ski masks so hair stays tucked.
                    </p>
                  )}

                  <div className="max-h-[340px] overflow-y-auto pr-1 space-y-4">
                    {GEAR_SECTIONS.map(({ slot, title, noneLabel }) => {
                      const items = GEAR_CATALOG.filter((g) => g.slot === slot);
                      const currentVal = getSlotValue(slot);
                      return (
                        <div key={slot} className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-slate-200">{title}</label>
                            <button
                              type="button"
                              onClick={() => update(slot, 'none' as CharacterData[typeof slot])}
                              className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                                currentVal === 'none'
                                  ? 'bg-cyan-600/90 border-cyan-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {noneLabel}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-1.5">
                            {items.map((item) => {
                              const owned = ownedSet.has(item.id);
                              const active = currentVal === item.value;
                              const style = RARITY_STYLES[item.rarity];
                              const canAfford = cash >= item.price;
                              const busy = buyingId === item.id;
                              const toggleItem = () => {
                                setShopMsg(null);
                                if (slot === 'gloves') setZoom('full');
                                else setZoom('face');
                                if (owned && active) {
                                  update(slot, 'none' as CharacterData[typeof slot]);
                                } else {
                                  update(slot, item.value as CharacterData[typeof slot]);
                                }
                              };
                              return (
                                <div
                                  key={item.id}
                                  onClick={toggleItem}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      toggleItem();
                                    }
                                  }}
                                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                                    active ? 'bg-slate-800/95' : 'bg-slate-900/90 hover:bg-slate-800/60'
                                  }`}
                                  style={{ borderColor: active ? style.border : 'rgba(51,65,85,0.85)' }}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-semibold text-slate-100 truncate">
                                        {item.name}
                                      </span>
                                      <span
                                        className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide"
                                        style={{ color: style.color, backgroundColor: style.bg, border: `1px solid ${style.border}` }}
                                      >
                                        {style.label}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{item.desc}</p>
                                  </div>

                                  <div className="shrink-0">
                                    {owned ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleItem();
                                        }}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                          active
                                            ? 'bg-emerald-600 hover:bg-rose-600 text-white'
                                            : 'bg-cyan-700 hover:bg-cyan-600 text-white'
                                        }`}
                                      >
                                        {active && <Check className="w-3 h-3" />}
                                        {active ? 'Unequip' : 'Equip'}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy || !onBuyGear}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleBuy(item);
                                        }}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors ${
                                          canAfford
                                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                            : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700'
                                        } disabled:opacity-60`}
                                      >
                                        <Lock className="w-3 h-3" />
                                        {busy ? 'Buying...' : `Buy $${item.price.toLocaleString()}`}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="w-full py-3 px-4 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
          >
            {saving ? 'Saving...' : 'Save Character & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
