export interface CharacterData {
  skinColor: string;
  height: 'short' | 'medium' | 'tall';
  build: 'skinny' | 'average' | 'muscular' | 'chunky';
  hairstyle: string;
  hairColor: string;
  facialHair: 'none' | 'stubble' | 'goatee' | 'full_beard' | 'mustache';
  eyebrows: 'thin' | 'medium' | 'thick';
  eyeColor: string;
  shirtColor: string;
  pantsColor: string;
  shoesColor: string;
  hat: 'none' | 'cap' | 'bucket' | 'beanie' | 'fedora' | 'durag_black' | 'durag_pink' | 'durag_gold';
  mask?: 'none' | 'surgical_mask' | 'ski_mask';
  gloves?: 'none' | 'doctor_gloves' | 'tactical_gloves';
  accessory: 'none' | 'sunglasses' | 'chain' | 'both';
  outfitStyle?: 'tee' | 'hoodie' | 'jacket' | 'tank';
  customized: boolean;
}

export type GearRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type GearSlot = 'hat' | 'mask' | 'gloves' | 'accessory';

export interface GearItem {
  id: string;
  slot: GearSlot;
  value: string;
  name: string;
  rarity: GearRarity;
  price: number;
  desc: string;
}

export const RARITY_STYLES: Record<GearRarity, { label: string; color: string; bg: string; border: string }> = {
  common: { label: 'Common', color: '#cbd5e1', bg: 'rgba(100,116,139,0.2)', border: '#64748b' },
  rare: { label: 'Rare', color: '#38bdf8', bg: 'rgba(14,165,233,0.18)', border: '#0ea5e9' },
  epic: { label: 'Epic', color: '#c084fc', bg: 'rgba(168,85,247,0.2)', border: '#a855f7' },
  legendary: { label: 'Legendary', color: '#facc15', bg: 'rgba(234,179,8,0.18)', border: '#eab308' },
};

export const GEAR_CATALOG: GearItem[] = [
  // Masks
  { id: 'mask_surgical', slot: 'mask', value: 'surgical_mask', name: 'Surgical Doctor Mask', rarity: 'common', price: 300, desc: 'Pleated sky-blue medical mask' },
  { id: 'mask_ski', slot: 'mask', value: 'ski_mask', name: 'Tactical Ski Mask', rarity: 'rare', price: 950, desc: 'Snug knit balaclava with eye ports' },
  // Gloves
  { id: 'gloves_doctor', slot: 'gloves', value: 'doctor_gloves', name: 'Doctor Gloves', rarity: 'common', price: 250, desc: 'Fitted blue nitrile medical gloves' },
  { id: 'gloves_tactical', slot: 'gloves', value: 'tactical_gloves', name: 'Tactical Gloves', rarity: 'rare', price: 800, desc: 'Armored black matte street gloves' },
  // Hats & Durags
  { id: 'hat_beanie', slot: 'hat', value: 'beanie', name: 'Cuffed Knit Beanie', rarity: 'common', price: 300, desc: 'Warm ribbed cuffed street beanie' },
  { id: 'hat_cap', slot: 'hat', value: 'cap', name: 'Vice Snapback Cap', rarity: 'common', price: 350, desc: 'Structured 6-panel curved visor cap' },
  { id: 'hat_durag_black', slot: 'hat', value: 'durag_black', name: 'Silk Black Durag', rarity: 'rare', price: 850, desc: 'Sleek fitted silk wave durag + buzz' },
  { id: 'hat_bucket', slot: 'hat', value: 'bucket', name: 'Designer Bucket Hat', rarity: 'rare', price: 900, desc: 'Tailored wide-brim coastal bucket hat' },
  { id: 'hat_durag_pink', slot: 'hat', value: 'durag_pink', name: 'Vice Neon Durag', rarity: 'epic', price: 1850, desc: 'Glossy magenta silk durag + buzz' },
  { id: 'hat_fedora', slot: 'hat', value: 'fedora', name: 'Vice Noir Fedora', rarity: 'epic', price: 2200, desc: 'Pinched crown fedora with silk band' },
  { id: 'hat_durag_gold', slot: 'hat', value: 'durag_gold', name: '24K Gold Silk Durag', rarity: 'legendary', price: 4200, desc: 'Royal satin gold durag + buzz' },
  // Accessories
  { id: 'acc_sunglasses', slot: 'accessory', value: 'sunglasses', name: 'Vice Aviator Shades', rarity: 'common', price: 400, desc: 'Mirrored cyan coastal shades' },
  { id: 'acc_chain', slot: 'accessory', value: 'chain', name: 'Cuban Gold Chain', rarity: 'epic', price: 2000, desc: 'Heavy gold link chain & pendant' },
  { id: 'acc_both', slot: 'accessory', value: 'both', name: 'Iced Out Combo', rarity: 'legendary', price: 4500, desc: 'Aviator shades paired with gold chain' },
];

export const DEFAULT_OWNED_GEAR: string[] = [];

export interface InventoryItem {
  id: string;
  name: string;
  type: 'heal' | 'gun' | 'melee' | 'armor' | 'ammo' | 'explosive';
  qty: number;
  heal?: number;
  ammo?: number;
  reserve?: number;
  damage?: number;
  target?: string;
  amount?: number;
  armor?: number;
  price?: number;
}

export interface Keybinds {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  sprint: string;
  crouch: string;
  vehicle: string;
  interact: string;
  wheel: string;
  map: string;
  inventory: string;
  camera: string;
  reload: string;
}

export interface MobileLayout {
  scale: number;
  opacity: number;
  offsetY: number;
}

export interface GangSummary {
  id: number;
  name: string;
  color: string;
  emblem: string;
  role: 'Leader' | 'Officer' | 'Member';
  leaderId: number;
}

export interface PlayerProfile {
  id: number;
  username: string;
  cash: number;
  health: number;
  armor: number;
  x: number;
  y: number;
  z: number;
  character: CharacterData;
  inventory: InventoryItem[];
  keybinds: Keybinds;
  mobileLayout: MobileLayout;
  gang: GangSummary | null;
  ownedGear?: string[];
  isMod?: boolean;
}

export interface HeistHudState {
  active: boolean;
  poiId: string;
  poiName: string;
  poiType: 'bank' | 'gas' | 'jewelry' | 'museum';
  bagCash: number;
  hasBag: boolean;
  actionPrompt: string | null;
  actionKind: 'grab_cash' | 'lockpick' | 'plant_c4' | 'loot_vault' | 'exit' | 'threaten' | null;
  c4Count: number;
  c4Timer: number | null;
  vaultOpen: boolean;
  safeLooted: boolean;
  tackled: boolean;
  tackleProgress: number;
  tellerStatus?: string;
}

export interface LobbySummary {
  id: number;
  name: string;
  players: number;
  maxPlayers: number;
}

export interface VehicleState {
  id: string;
  cat: 'sedan' | 'suv' | 'truck';
  subtype: string;
  color: string;
  maxSpeed: number;
  accel: number;
  handling: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  driverId: string | null;
  speed: number;
}

export interface LivePlayerState {
  id: string;
  userId: number;
  username: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: string;
  crouching: boolean;
  sprinting: boolean;
  health: number;
  armor: number;
  cash: number;
  equippedWeapon: string;
  vehicleId: string | null;
  character: CharacterData;
  inventory: InventoryItem[];
  gang: GangSummary | null;
  dead: boolean;
}

export interface Territory {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  owner_gang_id: number | null;
  owner_gang_name: string | null;
  owner_color: string | null;
}

export interface ChatMessage {
  id: string;
  sender: string;
  gang: string;
  gangColor: string;
  text: string;
}

export interface KillFeedItem {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
}

export interface Transaction {
  id: number;
  type: string;
  amount: number;
  description: string;
  created_at: string;
}

export interface POI {
  id: string;
  type:
    | 'bank'
    | 'gas'
    | 'jewelry'
    | 'museum'
    | 'hospital'
    | 'police'
    | 'clothing'
    | 'barber'
    | 'mechanic'
    | 'dealer'
    | 'restaurant'
    | 'weapons'
    | 'safehouse';
  name: string;
  x: number;
  z: number;
  color: string;
  tag: string;
  reward?: number;
}

export interface StoredVehicle {
  id: number;
  cat: 'sedan' | 'suv' | 'truck';
  subtype: string;
  color: string;
  colorName: string;
  maxSpeed: number;
  accel: number;
  handling: number;
  hp: number;
  maxHp: number;
}

export const SAFEHOUSE_GARAGE_POS = { x: 138, z: -38 };

export interface DealershipVehicle {
  id: string;
  subtype: string;
  cat: 'sedan' | 'suv' | 'truck';
  color: string;
  price: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  hp: number;
}

export const DEFAULT_CHARACTER: CharacterData = {
  skinColor: '#c68642',
  height: 'medium',
  build: 'average',
  hairstyle: 'fade',
  hairColor: '#1a1a1a',
  facialHair: 'none',
  eyebrows: 'medium',
  eyeColor: '#3b2417',
  shirtColor: '#ec4899',
  pantsColor: '#1e293b',
  shoesColor: '#f8fafc',
  hat: 'none',
  mask: 'none',
  gloves: 'none',
  accessory: 'none',
  outfitStyle: 'jacket',
  customized: false,
};

export const DEFAULT_INVENTORY: InventoryItem[] = [
  { id: 'zombix', name: 'Zombix', type: 'heal', qty: 3, heal: 40 },
  { id: 'glock', name: 'Glock', type: 'gun', qty: 1, ammo: 15, reserve: 60, damage: 22 },
  { id: 'switchblade', name: 'Switchblade', type: 'melee', qty: 1, damage: 28 },
];

export const DEFAULT_KEYBINDS: Keybinds = {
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
};

export const DEFAULT_MOBILE_LAYOUT: MobileLayout = {
  scale: 1,
  opacity: 0.85,
  offsetY: 0,
};

export const SKIN_COLORS = [
  '#fde2c8',
  '#f5cba7',
  '#e0ac69',
  '#c68642',
  '#8d5524',
  '#5c3317',
  '#3b1e0d',
];

export const HAIR_COLORS = [
  '#111111',
  '#3b2417',
  '#78350f',
  '#d97706',
  '#facc15',
  '#dc2626',
  '#ec4899',
  '#38bdf8',
  '#e5e7eb',
];

export const HAIRSTYLES: Array<[string, string]> = [
  ['afro', 'Afro'],
  ['short_afro', 'Short Afro'],
  ['twists', 'Twists'],
  ['two_strand_twists', 'Two-Strand Twists'],
  ['dreadlocks', 'Dreadlocks'],
  ['long_locs', 'Long Locs'],
  ['cornrows', 'Cornrows'],
  ['box_braids', 'Box Braids'],
  ['fade', 'Fade'],
  ['waves', 'Waves'],
  ['buzz', 'Buzz Cut'],
  ['hightop', 'High-Top Fade'],
  ['curly_fade', 'Curly Fade'],
  ['straight_short', 'Straight Short'],
  ['straight_long', 'Straight Long'],
  ['side_part', 'Side Part'],
  ['middle_part', 'Middle Part'],
  ['slick_back', 'Slicked Back'],
  ['undercut', 'Undercut'],
  ['messy', 'Messy Hair'],
  ['spiky', 'Spiky Hair'],
  ['wavy', 'Wavy Hair'],
  ['long_layered', 'Long Layered'],
  ['ponytail', 'Ponytail'],
  ['bun', 'Bun'],
  ['bob', 'Bob Cut'],
];

export const SHOP_CATALOG: Record<string, InventoryItem & { price: number }> = {
  zombix: { id: 'zombix', name: 'Zombix', type: 'heal', price: 75, heal: 40, qty: 1 },
  armor_vest: { id: 'armor_vest', name: 'Kevlar Vest', type: 'armor', price: 250, armor: 100, qty: 1 },
  glock_ammo: { id: 'glock_ammo', name: '9mm Ammo (30)', type: 'ammo', target: 'glock', amount: 30, price: 120, qty: 1 },
  smg: { id: 'smg', name: 'Vice SMG', type: 'gun', price: 1200, ammo: 30, reserve: 120, damage: 18, qty: 1 },
  smg_ammo: { id: 'smg_ammo', name: 'SMG Ammo (60)', type: 'ammo', target: 'smg', amount: 60, price: 160, qty: 1 },
  shotgun: { id: 'shotgun', name: 'Street Shotgun', type: 'gun', price: 1850, ammo: 6, reserve: 24, damage: 34, qty: 1 },
  shotgun_ammo: { id: 'shotgun_ammo', name: '12ga Shells (16)', type: 'ammo', target: 'shotgun', amount: 16, price: 140, qty: 1 },
  rifle: { id: 'rifle', name: 'Vice Carbine AR', type: 'gun', price: 2600, ammo: 30, reserve: 90, damage: 25, qty: 1 },
  rifle_ammo: { id: 'rifle_ammo', name: '5.56 Ammo (60)', type: 'ammo', target: 'rifle', amount: 60, price: 200, qty: 1 },
  c4: { id: 'c4', name: 'C4 Charge (Vault)', type: 'explosive', price: 1500, qty: 1 },
  burger: { id: 'burger', name: 'Beach Burger', type: 'heal', price: 35, heal: 25, qty: 1 },
};

export const DEALERSHIP_CATALOG: DealershipVehicle[] = [
  { id: 'reg_sedan', subtype: 'Regular Sedan', cat: 'sedan', color: '#3b82f6', price: 600, maxSpeed: 36, accel: 20, handling: 2.7, hp: 110 },
  { id: 'sport_sedan', subtype: 'Sports Sedan', cat: 'sedan', color: '#ef4444', price: 1500, maxSpeed: 46, accel: 28, handling: 3.1, hp: 105 },
  { id: 'lux_suv', subtype: 'Luxury SUV', cat: 'suv', color: '#f1f5f9', price: 1200, maxSpeed: 36, accel: 20, handling: 2.4, hp: 155 },
  { id: 'off_suv', subtype: 'Off-road SUV', cat: 'suv', color: '#d97706', price: 1350, maxSpeed: 34, accel: 19, handling: 2.3, hp: 175 },
  { id: 'heavy_truck', subtype: 'Heavy-Duty Truck', cat: 'truck', color: '#475569', price: 1800, maxSpeed: 28, accel: 14, handling: 1.8, hp: 240 },
];

export const POIS: POI[] = [
  { id: 'bank_dt', type: 'bank', name: 'Vice Central Bank', x: -112, z: -112, color: '#22c55e', tag: 'BANK', reward: 70000 },
  { id: 'bank_bch', type: 'bank', name: 'Oceanfront Savings Bank', x: 202, z: -118, color: '#22c55e', tag: 'BANK', reward: 70000 },
  { id: 'gas_1', type: 'gas', name: 'Vice Fuel Station North', x: -34, z: -192, color: '#f97316', tag: 'FUEL', reward: 2200 },
  { id: 'gas_2', type: 'gas', name: 'Palms Gas & Mart', x: 122, z: 192, color: '#f97316', tag: 'FUEL', reward: 2200 },
  { id: 'jewel_1', type: 'jewelry', name: 'Starlight Diamond Co.', x: 122, z: -120, color: '#38bdf8', tag: 'GEMS', reward: 8500 },
  { id: 'jewel_2', type: 'jewelry', name: 'Coral Gems', x: -198, z: 24, color: '#38bdf8', tag: 'GEMS', reward: 8500 },
  { id: 'museum_1', type: 'museum', name: 'Vice Art & Relic Museum', x: -36, z: -36, color: '#eab308', tag: 'ART', reward: 12000 },
  { id: 'hospital_1', type: 'hospital', name: 'Vice Beach Hospital', x: -46, z: 124, color: '#ef4444', tag: 'MED' },
  { id: 'police_1', type: 'police', name: 'VBPD Headquarters', x: 42, z: -120, color: '#3b82f6', tag: 'GEAR' },
  { id: 'cloth_1', type: 'clothing', name: 'Neon Drip Apparel', x: 118, z: 22, color: '#ec4899', tag: 'DRIP' },
  { id: 'barber_1', type: 'barber', name: 'Vice Cuts Barbershop', x: 40, z: 118, color: '#a855f7', tag: 'CUTS' },
  { id: 'mech_1', type: 'mechanic', name: 'Pay-N-Spray Customs', x: -122, z: 118, color: '#f59e0b', tag: 'FIX' },
  { id: 'dealer_1', type: 'dealer', name: 'Sunshine Motors', x: 196, z: 118, color: '#14b8a6', tag: 'CARS' },
  { id: 'rest_1', type: 'restaurant', name: 'Sunset Diner', x: 202, z: 22, color: '#fb7185', tag: 'FOOD' },
  { id: 'guns_1', type: 'weapons', name: 'Vice Armory (Downtown)', x: -198, z: -118, color: '#f43f5e', tag: 'GUNS' },
  { id: 'guns_2', type: 'weapons', name: 'Beachside Tactical Arms', x: 198, z: 192, color: '#f43f5e', tag: 'GUNS' },
  { id: 'safehouse_1', type: 'safehouse', name: 'Vice Heights Safehouse', x: 122, z: -38, color: '#a78bfa', tag: 'HOME' },
];
