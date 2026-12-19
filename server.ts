import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { Server, type Socket } from 'socket.io';
import initSqlJs, { type Database } from 'sql.js';
import {
  DEALERSHIP_CATALOG,
  DEFAULT_CHARACTER,
  DEFAULT_INVENTORY,
  DEFAULT_KEYBINDS,
  DEFAULT_MOBILE_LAYOUT,
  GEAR_CATALOG,
  POIS,
  SHOP_CATALOG,
  type CharacterData,
  type GangSummary,
  type InventoryItem,
  type LivePlayerState,
  type LobbySummary,
  type Territory,
  type VehicleState,
} from './src/game/constants.ts';

const GEAR_BY_ID = new Map(GEAR_CATALOG.map((g) => [g.id, g]));
const GEAR_BY_SLOT_VALUE = new Map(GEAR_CATALOG.map((g) => [`${g.slot}:${g.value}`, g]));

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const DB_PATH = path.join(__dirname, 'vice_beach.db');
const MAX_LOBBY_PLAYERS = 15;
const LOBBY_IDS = [1, 2, 3, 4] as const;
const isProd = process.env.NODE_ENV === 'production';

// Authoritative lookup maps so the server never trusts client-sent prices or heist rewards
const ROBBERY_BY_ID = new Map(
  POIS.filter((p) => p.reward && ['bank', 'gas', 'jewelry', 'museum'].includes(p.type)).map((p) => [
    p.id,
    { name: p.name, reward: p.reward as number },
  ])
);
const DEALERSHIP_BY_ID = new Map(DEALERSHIP_CATALOG.map((v) => [v.id, v]));
const PICKUP_ALLOWLIST: Record<string, InventoryItem> = {
  zombix: { id: 'zombix', name: 'Zombix', type: 'heal', qty: 1, heal: 40 },
  burger: { id: 'burger', name: 'Beach Burger', type: 'heal', qty: 1, heal: 25 },
};

// Profanity / hate-speech filter
const BANNED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'pussy', 'whore', 'slut',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'chink', 'spic', 'kike', 'wetback', 'tranny',
  'coon', 'cracker', 'dyke', 'rape', 'nazi', 'hitler', 'kill yourself', 'kys',
];

function containsProfanity(text: unknown): boolean {
  if (!text) return false;
  const normalized = String(text).toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const compact = normalized.replace(/\s+/g, '');
  return BANNED_WORDS.some((w) => {
    const wc = w.replace(/\s+/g, '');
    return normalized.includes(w) || compact.includes(wc);
  });
}

function sanitizeProfanity(text: unknown): string {
  if (!text) return '';
  let out = String(text);
  for (const w of BANNED_WORDS) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, '*'.repeat(w.length));
  }
  return out;
}

function sanitizeColor(value: unknown, fallback: string): string {
  const s = String(value || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function sanitizeCharacter(
  input: Partial<CharacterData> | undefined,
  ownedGear: string[] = []
): CharacterData {
  const heights = new Set(['short', 'medium', 'tall']);
  const builds = new Set(['skinny', 'average', 'muscular', 'chunky']);
  const facials = new Set(['none', 'stubble', 'goatee', 'full_beard', 'mustache']);
  const brows = new Set(['thin', 'medium', 'thick']);
  const hats = new Set(['none', 'cap', 'bucket', 'beanie', 'fedora', 'durag_black', 'durag_pink', 'durag_gold']);
  const masks = new Set(['none', 'surgical_mask', 'ski_mask']);
  const gloves = new Set(['none', 'doctor_gloves', 'tactical_gloves']);
  const accessories = new Set(['none', 'sunglasses', 'chain', 'both']);
  const outfits = new Set(['tee', 'hoodie', 'jacket', 'tank']);
  const ownedSet = new Set(ownedGear);

  const allowSlot = (slot: string, value: string): string => {
    if (value === 'none') return 'none';
    const item = GEAR_BY_SLOT_VALUE.get(`${slot}:${value}`);
    if (!item) return 'none';
    return ownedSet.has(item.id) ? value : 'none';
  };

  const rawHat = hats.has(String(input?.hat)) ? String(input!.hat) : 'none';
  const rawMask = masks.has(String(input?.mask)) ? String(input!.mask) : 'none';
  const rawGloves = gloves.has(String(input?.gloves)) ? String(input!.gloves) : 'none';
  const rawAcc = accessories.has(String(input?.accessory)) ? String(input!.accessory) : 'none';

  return {
    skinColor: sanitizeColor(input?.skinColor, DEFAULT_CHARACTER.skinColor),
    height: heights.has(String(input?.height)) ? (input!.height as CharacterData['height']) : DEFAULT_CHARACTER.height,
    build: builds.has(String(input?.build)) ? (input!.build as CharacterData['build']) : DEFAULT_CHARACTER.build,
    hairstyle: typeof input?.hairstyle === 'string' ? input.hairstyle.slice(0, 32) : DEFAULT_CHARACTER.hairstyle,
    hairColor: sanitizeColor(input?.hairColor, DEFAULT_CHARACTER.hairColor),
    facialHair: facials.has(String(input?.facialHair)) ? (input!.facialHair as CharacterData['facialHair']) : DEFAULT_CHARACTER.facialHair,
    eyebrows: brows.has(String(input?.eyebrows)) ? (input!.eyebrows as CharacterData['eyebrows']) : DEFAULT_CHARACTER.eyebrows,
    eyeColor: sanitizeColor(input?.eyeColor, DEFAULT_CHARACTER.eyeColor),
    shirtColor: sanitizeColor(input?.shirtColor, DEFAULT_CHARACTER.shirtColor),
    pantsColor: sanitizeColor(input?.pantsColor, DEFAULT_CHARACTER.pantsColor),
    shoesColor: sanitizeColor(input?.shoesColor, DEFAULT_CHARACTER.shoesColor),
    hat: allowSlot('hat', rawHat) as CharacterData['hat'],
    mask: allowSlot('mask', rawMask) as CharacterData['mask'],
    gloves: allowSlot('gloves', rawGloves) as CharacterData['gloves'],
    accessory: allowSlot('accessory', rawAcc) as CharacterData['accessory'],
    outfitStyle: outfits.has(String(input?.outfitStyle)) ? (input!.outfitStyle as CharacterData['outfitStyle']) : 'jacket',
    customized: true,
  };
}

let db: Database;

function saveDb() {
  if (!db) return;
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function dbAll<T = Record<string, unknown>>(sql: string, params: Array<number | string | null> = []): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

function dbGet<T = Record<string, unknown>>(sql: string, params: Array<number | string | null> = []): T | null {
  const rows = dbAll<T>(sql, params);
  return rows[0] || null;
}

function dbRun(sql: string, params: Array<number | string | null> = []) {
  db.run(sql, params);
  saveDb();
}

async function initDatabase() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      cash INTEGER DEFAULT 500,
      health INTEGER DEFAULT 100,
      armor INTEGER DEFAULT 0,
      x REAL DEFAULT 80,
      y REAL DEFAULT 0.04,
      z REAL DEFAULT 10,
      character_json TEXT NOT NULL,
      inventory_json TEXT NOT NULL,
      keybinds_json TEXT NOT NULL,
      mobile_layout_json TEXT NOT NULL,
      owned_gear_json TEXT DEFAULT '[]',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS friends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      friend_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS blocks (
      blocker_id INTEGER NOT NULL,
      blocked_id INTEGER NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL,
      target_username TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS gangs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      color TEXT NOT NULL,
      emblem TEXT NOT NULL,
      leader_id INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gang_members (
      gang_id INTEGER NOT NULL,
      user_id INTEGER UNIQUE NOT NULL,
      role TEXT NOT NULL DEFAULT 'Member'
    );
    CREATE TABLE IF NOT EXISTS gang_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gang_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      inviter_id INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS territories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      x REAL NOT NULL,
      z REAL NOT NULL,
      radius REAL NOT NULL,
      owner_gang_id INTEGER,
      owner_gang_name TEXT,
      owner_color TEXT
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS garage_vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      cat TEXT NOT NULL,
      subtype TEXT NOT NULL,
      color TEXT NOT NULL,
      color_name TEXT NOT NULL,
      max_speed REAL NOT NULL,
      accel REAL NOT NULL,
      handling REAL NOT NULL,
      hp REAL NOT NULL,
      max_hp REAL NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Safe migration for existing SQLite databases created before owned_gear_json / is_mod existed
  try {
    db.run(`ALTER TABLE users ADD COLUMN owned_gear_json TEXT DEFAULT '[]'`);
  } catch {
    // Column already exists
  }
  try {
    db.run(`ALTER TABLE users ADD COLUMN is_mod INTEGER DEFAULT 0`);
  } catch {
    // Column already exists
  }
  // Ensure root owner account Y2KJJ always has moderator privileges
  db.run(`UPDATE users SET is_mod = 1 WHERE LOWER(username) = 'y2kjj'`);

  const countRow = dbGet<{ c: number }>('SELECT COUNT(*) as c FROM territories');
  if (!countRow || Number(countRow.c) === 0) {
    const initialTerritories: Array<[string, string, number, number, number]> = [
      ['t_downtown', 'Downtown Plaza', -120, -120, 65],
      ['t_beach', 'Vice Beach Boardwalk', 240, 20, 70],
      ['t_projects', 'Little Palms Blocks', -240, 180, 65],
      ['t_docks', 'Harbor Industrial', 80, 280, 70],
    ];
    for (const [id, name, x, z, radius] of initialTerritories) {
      db.run('INSERT INTO territories (id, name, x, z, radius) VALUES (?, ?, ?, ?, ?)', [id, name, x, z, radius]);
    }
  }
  saveDb();
}

function addTransaction(userId: number, type: string, amount: number, description: string) {
  dbRun(
    'INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)',
    [userId, type, amount, description]
  );
}

interface DbUserRow {
  id: number;
  username: string;
  password_hash: string;
  cash: number;
  health: number;
  armor: number;
  x: number;
  y: number;
  z: number;
  character_json: string;
  inventory_json: string;
  keybinds_json: string;
  mobile_layout_json: string;
  owned_gear_json?: string;
  is_mod?: number;
}

interface DbGangRow {
  id: number;
  name: string;
  color: string;
  emblem: string;
  leader_id: number;
  role: GangSummary['role'];
}

function getOwnedGearList(u: DbUserRow): string[] {
  try {
    const parsed = JSON.parse(u.owned_gear_json || '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function getUserSafeProfile(userId: number) {
  const u = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  if (!u) return null;
  const gm = dbGet<DbGangRow>(
    'SELECT g.*, gm.role FROM gang_members gm JOIN gangs g ON g.id = gm.gang_id WHERE gm.user_id = ?',
    [userId]
  );
  return {
    id: u.id,
    username: u.username,
    cash: u.cash,
    health: u.health,
    armor: u.armor,
    x: u.x,
    y: u.y,
    z: u.z,
    character: JSON.parse(u.character_json),
    inventory: JSON.parse(u.inventory_json) as InventoryItem[],
    keybinds: JSON.parse(u.keybinds_json),
    mobileLayout: JSON.parse(u.mobile_layout_json),
    ownedGear: getOwnedGearList(u),
    isMod: Number(u.is_mod) === 1 || u.username.toLowerCase() === 'y2kjj',
    gang: gm
      ? { id: gm.id, name: gm.name, color: gm.color, emblem: gm.emblem, role: gm.role, leaderId: gm.leader_id }
      : null,
  };
}

function isUserMod(userId: number): boolean {
  const row = dbGet<{ username: string; is_mod: number }>('SELECT username, is_mod FROM users WHERE id = ?', [userId]);
  if (!row) return false;
  return Number(row.is_mod) === 1 || String(row.username || '').toLowerCase() === 'y2kjj';
}

const OWNER_USERNAME = 'y2kjj';

interface AuthPayload {
  id: number;
  username: string;
}

interface AuthRequest extends Request {
  user?: AuthPayload;
}

interface AuthSocket extends Socket {
  user?: AuthPayload;
}

function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET) as AuthPayload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

interface ActiveHeistSession {
  poiId: string;
  poiType: string;
  poiName: string;
  startedAt: number;
  vaultBlown: boolean;
  claimed: Record<string, number>;
  totalCash: number;
}

const HEIST_CAPS: Record<string, Record<string, number>> = {
  bank: { drawer_1: 5000, drawer_2: 5000, safe: 10000, vault: 50000 },
  jewelry: { drawer_1: 2000, drawer_2: 2000, safe: 4500 },
  museum: { drawer_1: 2500, drawer_2: 2500, safe: 7000 },
  gas: { drawer_1: 1100, drawer_2: 1100 },
};

function createSessionTerritories(): Territory[] {
  return [
    { id: 't_ocean_ave', name: 'Ocean Drive', x: 240, z: 20, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
    { id: 't_little_palms', name: 'Little Palms Ave', x: -240, z: 180, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
    { id: 't_bayshore', name: 'Bayshore Street', x: 80, z: 240, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
    { id: 't_coral_suburbs', name: 'Coral Suburbs', x: -160, z: -240, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
    { id: 't_sunset_blvd', name: 'Sunset Boulevard', x: 160, z: -240, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
    { id: 't_harbor_rd', name: 'Harbor Road', x: -240, z: -80, radius: 50, owner_gang_id: null, owner_gang_name: null, owner_color: null },
  ];
}

interface LobbyState {
  id: number;
  players: Map<string, LivePlayerState>;
  vehicles: Map<string, VehicleState>;
  territories: Territory[];
  activeHeists: Map<string, ActiveHeistSession>;
  apartmentGuests: Map<number, Set<number>>;
  playerApartmentOwner: Map<string, number>;
  robberyCooldowns: Record<string, number>;
  weather: string;
  timeOfDay: number;
}

function getColorName(hex: string): string {
  const clean = String(hex || '').trim().toLowerCase();
  const named: Record<string, string> = {
    '#ef4444': 'Red',
    '#b91c1c': 'Crimson',
    '#dc2626': 'Red',
    '#3b82f6': 'Blue',
    '#2563eb': 'Blue',
    '#1d4ed8': 'Royal Blue',
    '#6366f1': 'Indigo',
    '#111827': 'Black',
    '#0f172a': 'Obsidian',
    '#10b981': 'Emerald',
    '#059669': 'Green',
    '#22c55e': 'Green',
    '#e2e8f0': 'White',
    '#f1f5f9': 'Pearl White',
    '#f8fafc': 'White',
    '#d97706': 'Amber',
    '#f59e0b': 'Gold',
    '#facc15': 'Yellow',
    '#475569': 'Slate Gray',
    '#ec4899': 'Pink',
    '#a855f7': 'Purple',
    '#06b6d4': 'Cyan',
    '#38bdf8': 'Sky Blue',
  };
  if (named[clean]) return named[clean];
  const m = clean.match(/^#([0-9a-f]{6})$/);
  if (!m) return 'Custom';
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  if (r > 210 && g > 210 && b > 210) return 'White';
  if (r < 55 && g < 55 && b < 55) return 'Black';
  if (Math.abs(r - g) < 22 && Math.abs(g - b) < 22) return 'Silver';
  if (r >= g && r >= b) return g > 140 ? 'Orange' : b > 120 ? 'Pink' : 'Red';
  if (g >= r && g >= b) return b > 140 ? 'Teal' : 'Green';
  return r > 130 ? 'Purple' : 'Blue';
}

interface GarageRow {
  id: number;
  user_id: number;
  cat: 'sedan' | 'suv' | 'truck';
  subtype: string;
  color: string;
  color_name: string;
  max_speed: number;
  accel: number;
  handling: number;
  hp: number;
  max_hp: number;
}

function getUserGarage(userId: number) {
  return dbAll<GarageRow>('SELECT * FROM garage_vehicles WHERE user_id = ? ORDER BY id DESC', [userId]).map((r) => ({
    id: r.id,
    cat: r.cat,
    subtype: r.subtype,
    color: r.color,
    colorName: r.color_name,
    maxSpeed: Number(r.max_speed),
    accel: Number(r.accel),
    handling: Number(r.handling),
    hp: Number(r.hp),
    maxHp: Number(r.max_hp),
  }));
}

function createInitialLobbyVehicles(lobbyId: number): Map<string, VehicleState> {
  const specs: Array<Omit<VehicleState, 'id' | 'y' | 'rotY' | 'maxHp' | 'driverId' | 'speed'>> = [
    { cat: 'sedan', subtype: 'Regular Sedan', color: '#3b82f6', maxSpeed: 34, accel: 19, handling: 2.6, hp: 100, x: 77, z: 2 },
    { cat: 'sedan', subtype: 'Luxury Sedan', color: '#111827', maxSpeed: 39, accel: 22, handling: 2.8, hp: 120, x: -77, z: -45 },
    { cat: 'sedan', subtype: 'Sports Sedan', color: '#ef4444', maxSpeed: 46, accel: 28, handling: 3.1, hp: 95, x: 163, z: -38 },
    { cat: 'suv', subtype: 'Regular SUV', color: '#10b981', maxSpeed: 32, accel: 17, handling: 2.2, hp: 145, x: 83, z: 112 },
    { cat: 'suv', subtype: 'Luxury SUV', color: '#e2e8f0', maxSpeed: 36, accel: 20, handling: 2.4, hp: 155, x: -163, z: -120 },
    { cat: 'suv', subtype: 'Off-road SUV', color: '#d97706', maxSpeed: 33, accel: 18, handling: 2.3, hp: 170, x: 243, z: 118 },
    { cat: 'truck', subtype: 'Pickup Truck', color: '#b91c1c', maxSpeed: 30, accel: 16, handling: 2.0, hp: 180, x: -163, z: 138 },
    { cat: 'truck', subtype: 'Heavy-Duty Truck', color: '#475569', maxSpeed: 26, accel: 13, handling: 1.7, hp: 240, x: 38, z: 237 },
    { cat: 'truck', subtype: 'Work Truck', color: '#facc15', maxSpeed: 28, accel: 15, handling: 1.9, hp: 200, x: -38, z: 163 },
    { cat: 'sedan', subtype: 'Sports Sedan', color: '#ec4899', maxSpeed: 46, accel: 28, handling: 3.1, hp: 95, x: 110, z: 3 },
    { cat: 'suv', subtype: 'Regular SUV', color: '#6366f1', maxSpeed: 32, accel: 17, handling: 2.2, hp: 145, x: -3, z: -118 },
    { cat: 'truck', subtype: 'Pickup Truck', color: '#059669', maxSpeed: 30, accel: 16, handling: 2.0, hp: 180, x: -163, z: 10 },
  ];
  const map = new Map<string, VehicleState>();
  specs.forEach((s, idx) => {
    const vid = `veh_${lobbyId}_${idx + 1}`;
    map.set(vid, {
      id: vid,
      ...s,
      y: 0,
      rotY: (idx % 4) * (Math.PI / 2),
      maxHp: s.hp,
      driverId: null,
      speed: 0,
    });
  });
  return map;
}

const lobbies: Record<number, LobbyState> = {};
for (const id of LOBBY_IDS) {
  lobbies[id] = {
    id,
    players: new Map(),
    vehicles: createInitialLobbyVehicles(id),
    territories: createSessionTerritories(),
    activeHeists: new Map(),
    apartmentGuests: new Map(),
    playerApartmentOwner: new Map(),
    robberyCooldowns: {},
    weather: 'sunny',
    timeOfDay: 7.5, // Crisp Vice Beach morning start
  };
}

const onlineUsers = new Map<number, { socketId: string; lobbyId: number; username: string }>();

function getLobbySummary(): LobbySummary[] {
  return LOBBY_IDS.map((id) => ({
    id,
    name: `Lobby ${id}`,
    players: lobbies[id].players.size,
    maxPlayers: MAX_LOBBY_PLAYERS,
  }));
}

function findBestAvailableLobby(): number | null {
  for (const id of LOBBY_IDS) {
    if (lobbies[id].players.size < MAX_LOBBY_PLAYERS) return id;
  }
  return null;
}

async function startServer() {
  await initDatabase();
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: false },
  });

  app.use(express.json({ limit: '1mb' }));

  // --- AUTH ROUTES ---
  app.post('/api/register', async (req, res) => {
    try {
      const { username, password, confirmPassword } = req.body ?? {};
      const cleanName = String(username || '').trim();
      if (cleanName.length < 3 || cleanName.length > 16 || !/^[a-zA-Z0-9_]+$/.test(cleanName)) {
        res.status(400).json({ error: 'Username must be 3-16 letters, numbers, or underscores.' });
        return;
      }
      if (containsProfanity(cleanName)) {
        res.status(400).json({ error: 'Username violates the community name policy.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }
      const existing = dbGet<{ id: number }>('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [cleanName]);
      if (existing) {
        res.status(409).json({ error: 'Username already taken.' });
        return;
      }

      const hash = await bcrypt.hash(password, 10);
      const grantOwnerMod = cleanName.toLowerCase() === OWNER_USERNAME ? 1 : 0;
      dbRun(
        `INSERT INTO users (username, password_hash, character_json, inventory_json, keybinds_json, mobile_layout_json, is_mod)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          cleanName,
          hash,
          JSON.stringify(DEFAULT_CHARACTER),
          JSON.stringify(DEFAULT_INVENTORY),
          JSON.stringify(DEFAULT_KEYBINDS),
          JSON.stringify(DEFAULT_MOBILE_LAYOUT),
          grantOwnerMod,
        ]
      );
      const user = dbGet<{ id: number }>('SELECT id FROM users WHERE username = ?', [cleanName]);
      if (!user) {
        res.status(500).json({ error: 'Failed to create account.' });
        return;
      }
      addTransaction(user.id, 'bonus', 500, 'Welcome to Vice Beach starting cash');
      const token = jwt.sign({ id: user.id, username: cleanName }, JWT_SECRET, { expiresIn: '14d' });
      res.json({ token, profile: getUserSafeProfile(user.id), lobbies: getLobbySummary(), catalog: SHOP_CATALOG });
    } catch {
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.post('/api/login', async (req, res) => {
    try {
      const { username, password } = req.body ?? {};
      const user = dbGet<DbUserRow>('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [
        String(username || '').trim(),
      ]);
      if (!user) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      const ok = await bcrypt.compare(String(password || ''), user.password_hash);
      if (!ok) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '14d' });
      res.json({ token, profile: getUserSafeProfile(user.id), lobbies: getLobbySummary(), catalog: SHOP_CATALOG });
    } catch {
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.get('/api/me', authMiddleware, (req: AuthRequest, res) => {
    const profile = getUserSafeProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ profile, lobbies: getLobbySummary(), catalog: SHOP_CATALOG });
  });

  app.post('/api/character', authMiddleware, (req: AuthRequest, res) => {
    const u = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!u) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const owned = getOwnedGearList(u);
    const charData = sanitizeCharacter(req.body?.character, owned);
    dbRun('UPDATE users SET character_json = ? WHERE id = ?', [JSON.stringify(charData), req.user!.id]);
    const online = onlineUsers.get(req.user!.id);
    if (online) {
      const p = lobbies[online.lobbyId]?.players.get(online.socketId);
      if (p) {
        p.character = charData;
        io.to(`lobby_${online.lobbyId}`).emit('player_updated', { id: p.id, character: charData });
      }
    }
    res.json({ profile: getUserSafeProfile(req.user!.id) });
  });

  // Authoritative server-side gear purchase based strictly on GEAR_CATALOG rarity pricing
  app.post('/api/gear/buy', authMiddleware, (req: AuthRequest, res) => {
    const gearId = String(req.body?.gearId || '');
    const item = GEAR_BY_ID.get(gearId);
    if (!item) {
      res.status(404).json({ error: 'Gear item not found' });
      return;
    }
    const u = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!u) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const owned = getOwnedGearList(u);
    if (owned.includes(item.id)) {
      res.json({ profile: getUserSafeProfile(req.user!.id), alreadyOwned: true });
      return;
    }
    if (u.cash < item.price) {
      res.status(400).json({ error: `Need $${item.price.toLocaleString()} (you have $${u.cash.toLocaleString()})` });
      return;
    }
    const nextCash = u.cash - item.price;
    const nextOwned = [...owned, item.id];
    const currentChar = JSON.parse(u.character_json) as CharacterData;
    const updatedChar: CharacterData = {
      ...currentChar,
      [item.slot]: item.value,
    };
    dbRun('UPDATE users SET cash = ?, owned_gear_json = ?, character_json = ? WHERE id = ?', [
      nextCash,
      JSON.stringify(nextOwned),
      JSON.stringify(updatedChar),
      req.user!.id,
    ]);
    addTransaction(req.user!.id, 'purchase', -item.price, `Bought ${item.name} (${item.rarity})`);
    const online = onlineUsers.get(req.user!.id);
    if (online) {
      const p = lobbies[online.lobbyId]?.players.get(online.socketId);
      if (p) {
        p.cash = nextCash;
        p.character = updatedChar;
        io.to(`lobby_${online.lobbyId}`).emit('player_updated', { id: p.id, character: updatedChar });
      }
    }
    res.json({ profile: getUserSafeProfile(req.user!.id), purchased: item });
  });

  // --- SERVER-AUTHORITATIVE MODERATOR RBAC ENDPOINTS (Only Y2KJJ + promoted moderators!) ---
  function modMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
    if (!req.user || !isUserMod(req.user.id)) {
      res.status(403).json({ error: 'Moderator access required' });
      return;
    }
    next();
  }

  function listModPlayers() {
    const rows = dbAll<{ id: number; username: string; cash: number; is_mod: number }>(
      'SELECT id, username, cash, is_mod FROM users ORDER BY is_mod DESC, id ASC'
    );
    return rows.map((r) => {
      const online = onlineUsers.get(r.id);
      const isOwner = String(r.username || '').toLowerCase() === OWNER_USERNAME;
      return {
        id: r.id,
        username: r.username,
        cash: Number(r.cash) || 0,
        isMod: Number(r.is_mod) === 1 || isOwner,
        isOwner,
        online: Boolean(online),
        lobbyId: online?.lobbyId ?? null,
      };
    });
  }

  app.get('/api/mod/players', authMiddleware, modMiddleware, (_req: AuthRequest, res) => {
    res.json({ players: listModPlayers() });
  });

  app.post('/api/mod/give-cash', authMiddleware, modMiddleware, (req: AuthRequest, res) => {
    const amount = Math.floor(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount < 1 || amount > 10_000_000) {
      res.status(400).json({ error: 'Amount must be between $1 and $10,000,000' });
      return;
    }
    const targetIdRaw = req.body?.userId;
    const targetId = targetIdRaw !== undefined && targetIdRaw !== null ? Math.floor(Number(targetIdRaw)) : req.user!.id;
    const target = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [targetId]);
    if (!target) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    const nextCash = Math.min(999_999_999, Math.max(0, Number(target.cash) + amount));
    dbRun('UPDATE users SET cash = ? WHERE id = ?', [nextCash, target.id]);
    addTransaction(target.id, 'mod_grant', amount, `Moderator cash grant by ${req.user!.username}`);

    const updatedProfile = getUserSafeProfile(target.id);
    if (updatedProfile) {
      syncOnlineStats(target.id, updatedProfile);
    }
    res.json({
      profile: target.id === req.user!.id ? updatedProfile : getUserSafeProfile(req.user!.id),
      targetUsername: target.username,
      targetCash: nextCash,
      players: listModPlayers(),
    });
  });

  app.post('/api/mod/set-mod', authMiddleware, modMiddleware, (req: AuthRequest, res) => {
    const targetId = Math.floor(Number(req.body?.userId));
    const grant = Boolean(req.body?.isMod);
    if (!Number.isFinite(targetId) || targetId < 1) {
      res.status(400).json({ error: 'Invalid player ID' });
      return;
    }
    const target = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [targetId]);
    if (!target) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    if (String(target.username || '').toLowerCase() === OWNER_USERNAME && !grant) {
      res.status(400).json({ error: 'Cannot remove moderator from owner Y2KJJ' });
      return;
    }
    dbRun('UPDATE users SET is_mod = ? WHERE id = ?', [grant ? 1 : 0, target.id]);
    const updatedProfile = getUserSafeProfile(target.id);
    if (updatedProfile) {
      const online = onlineUsers.get(target.id);
      if (online) {
        io.to(online.socketId).emit('profile_sync', updatedProfile);
      }
    }
    res.json({
      targetUsername: target.username,
      isMod: grant,
      players: listModPlayers(),
    });
  });

  app.post('/api/settings', authMiddleware, (req: AuthRequest, res) => {
    const { keybinds, mobileLayout } = req.body ?? {};
    if (keybinds && typeof keybinds === 'object') {
      dbRun('UPDATE users SET keybinds_json = ? WHERE id = ?', [
        JSON.stringify({ ...DEFAULT_KEYBINDS, ...keybinds }),
        req.user!.id,
      ]);
    }
    if (mobileLayout && typeof mobileLayout === 'object') {
      const scale = Math.min(1.4, Math.max(0.7, Number(mobileLayout.scale) || 1));
      const opacity = Math.min(1, Math.max(0.4, Number(mobileLayout.opacity) || 0.85));
      const offsetY = Math.min(120, Math.max(-120, Number(mobileLayout.offsetY) || 0));
      dbRun('UPDATE users SET mobile_layout_json = ? WHERE id = ?', [
        JSON.stringify({ scale, opacity, offsetY }),
        req.user!.id,
      ]);
    }
    res.json({ ok: true });
  });

  app.get('/api/lobbies', authMiddleware, (_req, res) => {
    res.json({ lobbies: getLobbySummary() });
  });

  // --- FRIENDS, BLOCKS, REPORTS ---
  app.get('/api/friends', authMiddleware, (req: AuthRequest, res) => {
    const uid = req.user!.id;
    const accepted = dbAll<{ id: number; username: string }>(
      `SELECT u.id, u.username FROM friends f
       JOIN users u ON (CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END) = u.id
       WHERE (f.user_id = ? OR f.friend_id = ?) AND f.status = 'accepted'`,
      [uid, uid, uid]
    ).map((f) => {
      const on = onlineUsers.get(f.id);
      return { ...f, online: !!on, lobbyId: on ? on.lobbyId : null };
    });

    const incoming = dbAll<{ reqId: number; id: number; username: string }>(
      `SELECT f.id as reqId, u.id, u.username FROM friends f
       JOIN users u ON f.user_id = u.id
       WHERE f.friend_id = ? AND f.status = 'pending'`,
      [uid]
    );

    const outgoing = dbAll<{ reqId: number; id: number; username: string }>(
      `SELECT f.id as reqId, u.id, u.username FROM friends f
       JOIN users u ON f.friend_id = u.id
       WHERE f.user_id = ? AND f.status = 'pending'`,
      [uid]
    );

    const blocked = dbAll<{ id: number; username: string }>(
      'SELECT u.id, u.username FROM blocks b JOIN users u ON b.blocked_id = u.id WHERE b.blocker_id = ?',
      [uid]
    );
    res.json({ accepted, incoming, outgoing, blocked });
  });

  app.get('/api/users/search', authMiddleware, (req: AuthRequest, res) => {
    const q = `%${String(req.query.q || '').trim()}%`;
    const rows = dbAll<{ id: number; username: string }>(
      'SELECT id, username FROM users WHERE username LIKE ? AND id != ? LIMIT 12',
      [q, req.user!.id]
    );
    res.json({ users: rows });
  });

  app.post('/api/friends/request', authMiddleware, (req: AuthRequest, res) => {
    const target = dbGet<{ id: number; username: string }>(
      'SELECT id, username FROM users WHERE LOWER(username) = LOWER(?)',
      [String(req.body?.username || '').trim()]
    );
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (target.id === req.user!.id) {
      res.status(400).json({ error: 'Cannot add yourself.' });
      return;
    }
    const existing = dbGet(
      'SELECT * FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)',
      [req.user!.id, target.id, target.id, req.user!.id]
    );
    if (existing) {
      res.status(400).json({ error: 'Friend request or friendship already exists.' });
      return;
    }
    dbRun('INSERT INTO friends (user_id, friend_id, status) VALUES (?, ?, ?)', [
      req.user!.id,
      target.id,
      'pending',
    ]);
    const on = onlineUsers.get(target.id);
    if (on) io.to(on.socketId).emit('toast', `${req.user!.username} sent you a friend request.`);
    res.json({ ok: true });
  });

  app.post('/api/friends/respond', authMiddleware, (req: AuthRequest, res) => {
    const { reqId, accept } = req.body ?? {};
    const row = dbGet('SELECT * FROM friends WHERE id = ? AND friend_id = ?', [Number(reqId), req.user!.id]);
    if (!row) {
      res.status(404).json({ error: 'Request not found' });
      return;
    }
    if (accept) dbRun('UPDATE friends SET status = ? WHERE id = ?', ['accepted', Number(reqId)]);
    else dbRun('DELETE FROM friends WHERE id = ?', [Number(reqId)]);
    res.json({ ok: true });
  });

  app.delete('/api/friends/:friendId', authMiddleware, (req: AuthRequest, res) => {
    const fid = Number(req.params.friendId);
    dbRun(
      'DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)',
      [req.user!.id, fid, fid, req.user!.id]
    );
    res.json({ ok: true });
  });

  app.post('/api/block', authMiddleware, (req: AuthRequest, res) => {
    const target = dbGet<{ id: number }>(
      'SELECT id FROM users WHERE LOWER(username) = LOWER(?)',
      [String(req.body?.username || '').trim()]
    );
    if (!target || target.id === req.user!.id) {
      res.status(400).json({ error: 'Invalid player username.' });
      return;
    }
    dbRun('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)', [req.user!.id, target.id]);
    res.json({ ok: true });
  });

  app.post('/api/unblock', authMiddleware, (req: AuthRequest, res) => {
    dbRun('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [
      req.user!.id,
      Number(req.body?.userId),
    ]);
    res.json({ ok: true });
  });

  app.post('/api/report', authMiddleware, (req: AuthRequest, res) => {
    const username = String(req.body?.username || '').trim().slice(0, 32);
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    if (!username || !reason) {
      res.status(400).json({ error: 'Provide both username and reason.' });
      return;
    }
    dbRun('INSERT INTO reports (reporter_id, target_username, reason) VALUES (?, ?, ?)', [
      req.user!.id,
      username,
      reason,
    ]);
    res.json({ ok: true });
  });

  // --- GANG SYSTEM ---
  app.get('/api/gang', authMiddleware, (req: AuthRequest, res) => {
    const myGang = dbGet<DbGangRow>(
      'SELECT g.*, gm.role FROM gang_members gm JOIN gangs g ON g.id = gm.gang_id WHERE gm.user_id = ?',
      [req.user!.id]
    );
    const members = myGang
      ? dbAll<{ id: number; username: string; role: string }>(
          `SELECT u.id, u.username, gm.role FROM gang_members gm
           JOIN users u ON u.id = gm.user_id WHERE gm.gang_id = ?`,
          [myGang.id]
        ).map((m) => ({
          ...m,
          online: onlineUsers.has(m.id),
          lobbyId: onlineUsers.get(m.id)?.lobbyId || null,
        }))
      : [];
    const invites = dbAll(
      `SELECT gi.id, g.name, g.color, g.emblem, u.username as inviter
       FROM gang_invites gi
       JOIN gangs g ON g.id = gi.gang_id
       JOIN users u ON u.id = gi.inviter_id
       WHERE gi.target_user_id = ?`,
      [req.user!.id]
    );
    const on = onlineUsers.get(req.user!.id);
    const sessionLobbyId = on?.lobbyId || 1;
    const territories = lobbies[sessionLobbyId]?.territories || lobbies[1].territories;
    res.json({ gang: myGang, members, invites, territories });
  });

  app.post('/api/gang/create', authMiddleware, (req: AuthRequest, res) => {
    const { name, color, emblem } = req.body ?? {};
    const clean = String(name || '').trim();
    if (clean.length < 3 || clean.length > 18) {
      res.status(400).json({ error: 'Gang name must be 3-18 characters.' });
      return;
    }
    if (containsProfanity(clean)) {
      res.status(400).json({ error: 'Gang name violates the community name policy.' });
      return;
    }
    const inGang = dbGet('SELECT * FROM gang_members WHERE user_id = ?', [req.user!.id]);
    if (inGang) {
      res.status(400).json({ error: 'Leave your current gang first.' });
      return;
    }
    const dup = dbGet('SELECT id FROM gangs WHERE LOWER(name) = LOWER(?)', [clean]);
    if (dup) {
      res.status(409).json({ error: 'Gang name already exists.' });
      return;
    }
    const allowedEmblems = new Set(['Crown', 'Palm', 'Bolt', 'Shield', 'Star']);
    const safeEmblem = allowedEmblems.has(String(emblem)) ? String(emblem) : 'Crown';
    dbRun('INSERT INTO gangs (name, color, emblem, leader_id) VALUES (?, ?, ?, ?)', [
      clean,
      sanitizeColor(color, '#ec4899'),
      safeEmblem,
      req.user!.id,
    ]);
    const g = dbGet<{ id: number }>('SELECT id FROM gangs WHERE name = ?', [clean]);
    if (g) {
      dbRun('INSERT INTO gang_members (gang_id, user_id, role) VALUES (?, ?, ?)', [g.id, req.user!.id, 'Leader']);
    }
    syncPlayerGangOnline(req.user!.id);
    res.json({ ok: true });
  });

  app.post('/api/gang/invite', authMiddleware, (req: AuthRequest, res) => {
    const gm = dbGet<{ gang_id: number; role: string }>('SELECT gang_id, role FROM gang_members WHERE user_id = ?', [
      req.user!.id,
    ]);
    if (!gm || !['Leader', 'Officer'].includes(gm.role)) {
      res.status(403).json({ error: 'Only Leader or Officer can invite.' });
      return;
    }
    const target = dbGet<{ id: number }>('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [
      String(req.body?.username || '').trim(),
    ]);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (dbGet('SELECT * FROM gang_members WHERE user_id = ?', [target.id])) {
      res.status(400).json({ error: 'Player is already in a gang.' });
      return;
    }
    dbRun('INSERT INTO gang_invites (gang_id, target_user_id, inviter_id) VALUES (?, ?, ?)', [
      gm.gang_id,
      target.id,
      req.user!.id,
    ]);
    const on = onlineUsers.get(target.id);
    if (on) io.to(on.socketId).emit('toast', 'You received a gang invitation.');
    res.json({ ok: true });
  });

  app.post('/api/gang/respond', authMiddleware, (req: AuthRequest, res) => {
    const { inviteId, accept } = req.body ?? {};
    const inv = dbGet<{ gang_id: number }>(
      'SELECT * FROM gang_invites WHERE id = ? AND target_user_id = ?',
      [Number(inviteId), req.user!.id]
    );
    if (!inv) {
      res.status(404).json({ error: 'Invite not found' });
      return;
    }
    dbRun('DELETE FROM gang_invites WHERE id = ?', [Number(inviteId)]);
    if (accept) {
      if (dbGet('SELECT * FROM gang_members WHERE user_id = ?', [req.user!.id])) {
        res.status(400).json({ error: 'Already in a gang' });
        return;
      }
      dbRun('INSERT INTO gang_members (gang_id, user_id, role) VALUES (?, ?, ?)', [
        inv.gang_id,
        req.user!.id,
        'Member',
      ]);
      syncPlayerGangOnline(req.user!.id);
    }
    res.json({ ok: true });
  });

  app.post('/api/gang/leave', authMiddleware, (req: AuthRequest, res) => {
    const gm = dbGet<{ gang_id: number; role: string }>('SELECT gang_id, role FROM gang_members WHERE user_id = ?', [
      req.user!.id,
    ]);
    if (!gm) {
      res.status(400).json({ error: 'Not in a gang' });
      return;
    }
    dbRun('DELETE FROM gang_members WHERE user_id = ?', [req.user!.id]);
    const rem = dbAll<{ user_id: number }>('SELECT user_id FROM gang_members WHERE gang_id = ?', [gm.gang_id]);
    if (rem.length === 0) {
      for (const lid of LOBBY_IDS) {
        let changed = false;
        for (const t of lobbies[lid].territories) {
          if (t.owner_gang_id === gm.gang_id) {
            t.owner_gang_id = null;
            t.owner_gang_name = null;
            t.owner_color = null;
            changed = true;
          }
        }
        if (changed) {
          io.to(`lobby_${lid}`).emit('territories_updated', lobbies[lid].territories);
        }
      }
      dbRun('DELETE FROM gangs WHERE id = ?', [gm.gang_id]);
    } else if (gm.role === 'Leader') {
      dbRun('UPDATE gang_members SET role = ? WHERE user_id = ?', ['Leader', rem[0].user_id]);
      dbRun('UPDATE gangs SET leader_id = ? WHERE id = ?', [rem[0].user_id, gm.gang_id]);
    }
    syncPlayerGangOnline(req.user!.id);
    res.json({ ok: true });
  });

  app.post('/api/gang/member_action', authMiddleware, (req: AuthRequest, res) => {
    const targetUserId = Number(req.body?.targetUserId);
    const action = String(req.body?.action || '');
    const myGm = dbGet<{ gang_id: number; role: string }>('SELECT gang_id, role FROM gang_members WHERE user_id = ?', [
      req.user!.id,
    ]);
    if (!myGm || myGm.role !== 'Leader') {
      res.status(403).json({ error: 'Leader only' });
      return;
    }
    const targetGm = dbGet('SELECT * FROM gang_members WHERE user_id = ? AND gang_id = ?', [
      targetUserId,
      myGm.gang_id,
    ]);
    if (!targetGm || targetUserId === req.user!.id) {
      res.status(400).json({ error: 'Invalid member' });
      return;
    }
    if (action === 'promote') dbRun('UPDATE gang_members SET role = ? WHERE user_id = ?', ['Officer', targetUserId]);
    if (action === 'demote') dbRun('UPDATE gang_members SET role = ? WHERE user_id = ?', ['Member', targetUserId]);
    if (action === 'kick') {
      dbRun('DELETE FROM gang_members WHERE user_id = ?', [targetUserId]);
      syncPlayerGangOnline(targetUserId);
    }
    res.json({ ok: true });
  });

  // --- ECONOMY, TRANSACTIONS & SHOPS ---
  app.get('/api/transactions', authMiddleware, (req: AuthRequest, res) => {
    const rows = dbAll('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 30', [req.user!.id]);
    res.json({ transactions: rows });
  });

  app.post('/api/shop/buy', authMiddleware, (req: AuthRequest, res) => {
    const itemId = String(req.body?.itemId || '');
    const item = SHOP_CATALOG[itemId];
    if (!item) {
      res.status(400).json({ error: 'Item not found' });
      return;
    }
    const user = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!user || user.cash < item.price) {
      res.status(400).json({ error: 'Not enough cash.' });
      return;
    }

    const inv = JSON.parse(user.inventory_json) as InventoryItem[];
    if (item.type === 'armor') {
      dbRun('UPDATE users SET cash = cash - ?, armor = ? WHERE id = ?', [
        item.price,
        item.armor ?? 100,
        user.id,
      ]);
    } else if (item.type === 'ammo') {
      const gun = inv.find((i) => i.id === item.target);
      if (!gun) {
        res.status(400).json({ error: 'You do not own that weapon.' });
        return;
      }
      gun.reserve = (gun.reserve || 0) + (item.amount || 30);
      dbRun('UPDATE users SET cash = cash - ?, inventory_json = ? WHERE id = ?', [
        item.price,
        JSON.stringify(inv),
        user.id,
      ]);
    } else {
      const existing = inv.find((i) => i.id === item.id);
      if (existing && (item.type === 'heal' || item.type === 'explosive')) existing.qty += item.qty;
      else if (!existing) {
        inv.push({
          id: item.id,
          name: item.name,
          type: item.type,
          qty: item.qty,
          heal: item.heal,
          ammo: item.ammo,
          reserve: item.reserve,
          damage: item.damage,
        });
      }
      dbRun('UPDATE users SET cash = cash - ?, inventory_json = ? WHERE id = ?', [
        item.price,
        JSON.stringify(inv),
        user.id,
      ]);
    }
    addTransaction(user.id, 'purchase', -item.price, `Bought ${item.name}`);
    const updated = getUserSafeProfile(user.id);
    if (updated) syncOnlineStats(user.id, updated);
    res.json({ profile: updated });
  });

  // --- SAFEHOUSE PARKING GARAGE ENDPOINTS ---
  app.get('/api/garage', authMiddleware, (req: AuthRequest, res) => {
    res.json({ garage: getUserGarage(req.user!.id) });
  });

  app.post('/api/garage/store', authMiddleware, (req: AuthRequest, res) => {
    const existing = getUserGarage(req.user!.id);
    if (existing.length >= 10) {
      res.status(400).json({ error: 'Your Safehouse Garage is full (max 10 vehicles).' });
      return;
    }
    const rawCat = String(req.body?.cat || 'sedan');
    const cat: 'sedan' | 'suv' | 'truck' =
      rawCat === 'suv' || rawCat === 'truck' ? rawCat : 'sedan';
    const subtype = String(req.body?.subtype || 'Regular Sedan').slice(0, 36);
    const rawColor = String(req.body?.color || '#3b82f6');
    const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#3b82f6';
    const colorName = getColorName(color);
    const maxSpeed = Math.min(60, Math.max(18, Number(req.body?.maxSpeed) || 34));
    const accel = Math.min(40, Math.max(10, Number(req.body?.accel) || 19));
    const handling = Math.min(4.5, Math.max(1.2, Number(req.body?.handling) || 2.5));
    const maxHp = Math.min(300, Math.max(80, Number(req.body?.maxHp) || 110));
    const hp = Math.min(maxHp, Math.max(40, Number(req.body?.hp) || maxHp));

    dbRun(
      'INSERT INTO garage_vehicles (user_id, cat, subtype, color, color_name, max_speed, accel, handling, hp, max_hp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user!.id, cat, subtype, color, colorName, maxSpeed, accel, handling, hp, maxHp]
    );
    const vehicleId = String(req.body?.vehicleId || '');
    const online = onlineUsers.get(req.user!.id);
    if (online && vehicleId) {
      const lobby = lobbies[online.lobbyId];
      if (lobby) {
        const veh = lobby.vehicles.get(vehicleId);
        if (veh) {
          lobby.vehicles.delete(vehicleId);
          const p = lobby.players.get(online.socketId);
          if (p && p.vehicleId === vehicleId) p.vehicleId = null;
          io.to(`lobby_${online.lobbyId}`).emit('vehicle_removed', { id: vehicleId });
        }
      }
    }
    const garage = getUserGarage(req.user!.id);
    res.json({
      stored: { cat, subtype, color, colorName, maxSpeed, accel, handling, hp, maxHp },
      garage,
    });
  });

  app.post('/api/garage/spawn', authMiddleware, (req: AuthRequest, res) => {
    const vid = Math.floor(Number(req.body?.id));
    if (!Number.isFinite(vid) || vid <= 0) {
      res.status(400).json({ error: 'Invalid vehicle id.' });
      return;
    }
    const row = dbGet<GarageRow>('SELECT * FROM garage_vehicles WHERE id = ? AND user_id = ?', [
      vid,
      req.user!.id,
    ]);
    if (!row) {
      res.status(404).json({ error: 'Vehicle not found in your garage.' });
      return;
    }
    dbRun('DELETE FROM garage_vehicles WHERE id = ? AND user_id = ?', [vid, req.user!.id]);

    const online = onlineUsers.get(req.user!.id);
    let spawnedVehicle: VehicleState | null = null;
    if (online) {
      const lobby = lobbies[online.lobbyId];
      if (lobby) {
        const newId = `veh_gar_${req.user!.id}_${Date.now().toString(36)}`;
        spawnedVehicle = {
          id: newId,
          cat: row.cat,
          subtype: row.subtype,
          color: row.color,
          maxSpeed: Number(row.max_speed),
          accel: Number(row.accel),
          handling: Number(row.handling),
          hp: Number(row.max_hp),
          maxHp: Number(row.max_hp),
          x: 138,
          y: 0,
          z: -29,
          rotY: Math.PI,
          driverId: null,
          speed: 0,
        };
        lobby.vehicles.set(newId, spawnedVehicle);
        io.to(`lobby_${online.lobbyId}`).emit('vehicle_state', spawnedVehicle);
      }
    }
    res.json({
      vehicle: spawnedVehicle,
      colorName: row.color_name,
      subtype: row.subtype,
      garage: getUserGarage(req.user!.id),
    });
  });

  app.post('/api/pay', authMiddleware, (req: AuthRequest, res) => {
    const amount = Math.floor(Number(req.body?.amount));
    const targetName = String(req.body?.username || '').trim();
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      res.status(400).json({ error: 'Invalid transfer amount.' });
      return;
    }
    const sender = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    const receiver = dbGet<DbUserRow>('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [targetName]);
    if (!sender || !receiver || receiver.id === sender.id) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }
    if (sender.cash < amount) {
      res.status(400).json({ error: 'Insufficient funds.' });
      return;
    }

    dbRun('UPDATE users SET cash = cash - ? WHERE id = ?', [amount, sender.id]);
    dbRun('UPDATE users SET cash = cash + ? WHERE id = ?', [amount, receiver.id]);
    addTransaction(sender.id, 'transfer_out', -amount, `Paid ${receiver.username}`);
    addTransaction(receiver.id, 'transfer_in', amount, `Received from ${sender.username}`);

    const senderProf = getUserSafeProfile(sender.id);
    const recvProf = getUserSafeProfile(receiver.id);
    if (senderProf) syncOnlineStats(sender.id, senderProf);
    if (recvProf) syncOnlineStats(receiver.id, recvProf);
    const recvOn = onlineUsers.get(receiver.id);
    if (recvOn) io.to(recvOn.socketId).emit('toast', `${sender.username} sent you $${amount}.`);
    res.json({ profile: senderProf });
  });

  function syncPlayerGangOnline(userId: number) {
    const on = onlineUsers.get(userId);
    if (!on) return;
    const prof = getUserSafeProfile(userId);
    const p = lobbies[on.lobbyId]?.players.get(on.socketId);
    if (p && prof) {
      p.gang = prof.gang;
      io.to(`lobby_${on.lobbyId}`).emit('player_updated', { id: p.id, gang: p.gang });
      io.to(on.socketId).emit('profile_sync', prof);
    }
  }

  function syncOnlineStats(userId: number, profile: NonNullable<ReturnType<typeof getUserSafeProfile>>) {
    const on = onlineUsers.get(userId);
    if (!on) return;
    const p = lobbies[on.lobbyId]?.players.get(on.socketId);
    if (p) {
      p.cash = profile.cash;
      p.health = profile.health;
      p.armor = profile.armor;
      p.inventory = profile.inventory;
      io.to(`lobby_${on.lobbyId}`).emit('player_updated', { id: p.id, armor: profile.armor });
    }
    io.to(on.socketId).emit('profile_sync', profile);
  }

  // --- SOCKET.IO REAL-TIME MULTIPLAYER ---
  io.use((socket: AuthSocket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      next(new Error('Authentication required'));
      return;
    }
    try {
      socket.user = jwt.verify(token, JWT_SECRET) as AuthPayload;
      next();
    } catch {
      next(new Error('Invalid session'));
    }
  });

  io.on('connection', (socket: AuthSocket) => {
    let currentLobbyId: number | null = null;
    const uid = socket.user!.id;

    function leaveCurrentLobby() {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (p) {
        dbRun('UPDATE users SET x = ?, y = ?, z = ?, health = ?, armor = ? WHERE id = ?', [
          p.x,
          p.y,
          p.z,
          p.health,
          p.armor,
          p.userId,
        ]);
        if (p.vehicleId) {
          const v = lobby.vehicles.get(p.vehicleId);
          if (v && v.driverId === socket.id) {
            v.driverId = null;
            v.speed = 0;
            io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
          }
        }
        lobby.activeHeists.delete(socket.id);
        lobby.playerApartmentOwner.delete(socket.id);
        lobby.players.delete(socket.id);
        onlineUsers.delete(p.userId);
        socket.to(`lobby_${currentLobbyId}`).emit('player_left', { id: socket.id, username: p.username });
      }
      socket.leave(`lobby_${currentLobbyId}`);
      currentLobbyId = null;
      io.emit('lobby_counts', getLobbySummary());
    }

    socket.on('join_lobby', (payload: { mode?: string; friendId?: number; preferredLobby?: number } = {}) => {
      const prev = onlineUsers.get(uid);
      if (prev && prev.socketId !== socket.id) {
        const oldSock = io.sockets.sockets.get(prev.socketId);
        if (oldSock) oldSock.disconnect(true);
      }

      let targetLobbyId: number | null = null;
      if (payload.mode === 'friend' && payload.friendId) {
        const fOn = onlineUsers.get(Number(payload.friendId));
        if (!fOn) {
          socket.emit('join_error', 'Your friend is not currently in a lobby.');
          return;
        }
        if (lobbies[fOn.lobbyId].players.size >= MAX_LOBBY_PLAYERS) {
          socket.emit('join_error', `Friend's Lobby ${fOn.lobbyId} is full (15/15). Try again shortly.`);
          return;
        }
        targetLobbyId = fOn.lobbyId;
      } else if (payload.preferredLobby && lobbies[payload.preferredLobby]) {
        if (lobbies[payload.preferredLobby].players.size >= MAX_LOBBY_PLAYERS) {
          socket.emit('join_error', `Lobby ${payload.preferredLobby} is full (15/15).`);
          return;
        }
        targetLobbyId = payload.preferredLobby;
      } else {
        targetLobbyId = findBestAvailableLobby();
        if (!targetLobbyId) {
          socket.emit('join_error', 'All 4 lobbies are currently full (60/60 players). Waiting for an open slot.');
          return;
        }
      }

      leaveCurrentLobby();
      currentLobbyId = targetLobbyId;
      const lobby = lobbies[currentLobbyId];
      const profile = getUserSafeProfile(uid);
      if (!profile) return;

      const playerState: LivePlayerState = {
        id: socket.id,
        userId: uid,
        username: profile.username,
        x: profile.x,
        y: profile.y,
        z: profile.z,
        rotY: 0,
        anim: 'idle',
        crouching: false,
        sprinting: false,
        health: profile.health > 0 ? profile.health : 100,
        armor: profile.armor,
        cash: profile.cash,
        equippedWeapon: 'glock',
        vehicleId: null,
        character: profile.character,
        inventory: profile.inventory,
        gang: profile.gang,
        dead: false,
      };

      lobby.players.set(socket.id, playerState);
      onlineUsers.set(uid, { socketId: socket.id, lobbyId: currentLobbyId, username: profile.username });
      socket.join(`lobby_${currentLobbyId}`);

      socket.emit('lobby_joined', {
        lobbyId: currentLobbyId,
        self: playerState,
        players: Array.from(lobby.players.values()),
        vehicles: Array.from(lobby.vehicles.values()),
        territories: lobby.territories,
        weather: lobby.weather,
        timeOfDay: lobby.timeOfDay,
      });

      socket.to(`lobby_${currentLobbyId}`).emit('player_joined', playerState);
      io.emit('lobby_counts', getLobbySummary());
    });

    socket.on('player_move', (data) => {
      if (!currentLobbyId || !data) return;
      const lobby = lobbies[currentLobbyId];
      if (lobby.activeHeists.has(socket.id)) return;
      const p = lobby.players.get(socket.id);
      if (!p || p.dead) return;
      p.x = Math.max(-320, Math.min(320, Number(data.x) || 0));
      p.y = Math.max(0, Math.min(60, Number(data.y) || 0));
      p.z = Math.max(-320, Math.min(320, Number(data.z) || 0));
      p.rotY = Number(data.rotY) || 0;
      p.anim = typeof data.anim === 'string' ? data.anim.slice(0, 16) : 'idle';
      p.crouching = !!data.crouching;
      p.sprinting = !!data.sprinting;
      p.equippedWeapon = typeof data.equippedWeapon === 'string' ? data.equippedWeapon.slice(0, 24) : p.equippedWeapon;
      socket.to(`lobby_${currentLobbyId}`).emit('player_moved', {
        id: socket.id,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        anim: p.anim,
        crouching: p.crouching,
        sprinting: p.sprinting,
        equippedWeapon: p.equippedWeapon,
      });
    });

    socket.on('vehicle_enter', ({ vehicleId }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const v = lobby.vehicles.get(String(vehicleId));
      if (!p || !v || p.dead || (v.driverId && v.driverId !== socket.id)) return;
      v.driverId = socket.id;
      p.vehicleId = v.id;
      io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
      io.to(`lobby_${currentLobbyId}`).emit('player_updated', { id: p.id, vehicleId: v.id });
    });

    socket.on('vehicle_exit', () => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p || !p.vehicleId) return;
      const v = lobby.vehicles.get(p.vehicleId);
      if (v && v.driverId === socket.id) {
        v.driverId = null;
        v.speed = 0;
        io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
      }
      p.vehicleId = null;
      io.to(`lobby_${currentLobbyId}`).emit('player_updated', { id: p.id, vehicleId: null });
    });

    socket.on('claim_traffic_vehicle', (data) => {
      if (!currentLobbyId || !data || typeof data.id !== 'string' || !data.id.startsWith('hijack_')) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p || p.dead) return;
      // Cap hijacked vehicles per lobby to prevent memory abuse
      if (lobby.vehicles.size > 48) return;
      const allowedCats = new Set(['sedan', 'suv', 'truck']);
      const cat = allowedCats.has(String(data.cat)) ? (data.cat as VehicleState['cat']) : 'sedan';
      const v: VehicleState = {
        id: data.id.slice(0, 40),
        cat,
        subtype: String(data.subtype || 'Sedan').slice(0, 24),
        color: sanitizeColor(data.color, '#3b82f6'),
        maxSpeed: Math.min(48, Math.max(20, Number(data.maxSpeed) || 35)),
        accel: Math.min(30, Math.max(12, Number(data.accel) || 19)),
        handling: Math.min(3.5, Math.max(1.5, Number(data.handling) || 2.3)),
        hp: 120,
        maxHp: 120,
        x: Math.min(320, Math.max(-320, Number(data.x) || p.x)),
        y: 0.03,
        z: Math.min(320, Math.max(-320, Number(data.z) || p.z)),
        rotY: Number(data.rotY) || 0,
        driverId: socket.id,
        speed: 0,
      };
      lobby.vehicles.set(v.id, v);
      p.vehicleId = v.id;
      io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
      io.to(`lobby_${currentLobbyId}`).emit('player_updated', { id: p.id, vehicleId: v.id });
    });

    socket.on('vehicle_update', (data) => {
      if (!currentLobbyId || !data) return;
      const lobby = lobbies[currentLobbyId];
      const v = lobby.vehicles.get(String(data.id));
      if (!v || v.driverId !== socket.id) return;
      v.x = Math.max(-320, Math.min(320, Number(data.x) || 0));
      v.y = 0;
      v.z = Math.max(-320, Math.min(320, Number(data.z) || 0));
      v.rotY = Number(data.rotY) || 0;
      v.speed = Math.max(-v.maxSpeed, Math.min(v.maxSpeed, Number(data.speed) || 0));
      v.hp = Math.max(0, Math.min(v.maxHp, Number(data.hp) || 0));
      socket.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
    });

    socket.on('vehicle_repair', ({ vehicleId }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const v = lobby.vehicles.get(String(vehicleId));
      if (!p || !v) return;
      const cost = 150;
      const user = dbGet<{ cash: number }>('SELECT cash FROM users WHERE id = ?', [p.userId]);
      if (!user || user.cash < cost) {
        socket.emit('toast', 'Need $150 to repair vehicle.');
        return;
      }
      dbRun('UPDATE users SET cash = cash - ? WHERE id = ?', [cost, p.userId]);
      addTransaction(p.userId, 'repair', -cost, `Repaired ${v.subtype}`);
      v.hp = v.maxHp;
      p.cash = user.cash - cost;
      io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      socket.emit('toast', `${v.subtype} repaired for $${cost}.`);
    });

    socket.on('spawn_dealership_vehicle', ({ vehicleCatalogId }) => {
      if (!currentLobbyId) return;
      const spec = DEALERSHIP_BY_ID.get(String(vehicleCatalogId || ''));
      if (!spec) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p) return;
      const user = dbGet<{ cash: number }>('SELECT cash FROM users WHERE id = ?', [p.userId]);
      if (!user || user.cash < spec.price) {
        socket.emit('toast', `Need $${spec.price} to purchase ${spec.subtype}.`);
        return;
      }
      dbRun('UPDATE users SET cash = cash - ? WHERE id = ?', [spec.price, p.userId]);
      addTransaction(p.userId, 'vehicle', -spec.price, `Purchased ${spec.subtype}`);
      const vid = `veh_${currentLobbyId}_${Date.now()}`;
      const newVeh: VehicleState = {
        id: vid,
        cat: spec.cat,
        subtype: spec.subtype,
        color: spec.color,
        maxSpeed: spec.maxSpeed,
        accel: spec.accel,
        handling: spec.handling,
        hp: spec.hp,
        maxHp: spec.hp,
        x: Math.min(285, p.x + 6),
        y: 0,
        z: Math.min(285, p.z + 6),
        rotY: p.rotY,
        driverId: null,
        speed: 0,
      };
      lobby.vehicles.set(vid, newVeh);
      io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', newVeh);
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      socket.emit('toast', `Delivered your new ${spec.subtype}.`);
    });

    socket.on('use_item', ({ itemId }) => {
      if (!currentLobbyId) return;
      const p = lobbies[currentLobbyId].players.get(socket.id);
      if (!p || p.dead) return;
      const user = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [p.userId]);
      if (!user) return;
      const inv = JSON.parse(user.inventory_json) as InventoryItem[];
      const item = inv.find((i) => i.id === itemId);
      if (!item || item.qty <= 0 || item.type !== 'heal') return;
      item.qty -= 1;
      if (item.qty === 0) inv.splice(inv.indexOf(item), 1);
      p.health = Math.min(100, p.health + (item.heal || 40));
      dbRun('UPDATE users SET health = ?, inventory_json = ? WHERE id = ?', [
        p.health,
        JSON.stringify(inv),
        p.userId,
      ]);
      p.inventory = inv;
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      io.to(`lobby_${currentLobbyId}`).emit('player_updated', { id: p.id, health: p.health });
    });

    socket.on('pickup_item', ({ itemId }) => {
      if (!currentLobbyId) return;
      const allowed = PICKUP_ALLOWLIST[String(itemId || '')];
      if (!allowed) return;
      const p = lobbies[currentLobbyId].players.get(socket.id);
      if (!p) return;
      const user = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [p.userId]);
      if (!user) return;
      const inv = JSON.parse(user.inventory_json) as InventoryItem[];
      const ex = inv.find((i) => i.id === allowed.id);
      if (ex) ex.qty += allowed.qty;
      else inv.push({ ...allowed });
      dbRun('UPDATE users SET inventory_json = ? WHERE id = ?', [JSON.stringify(inv), p.userId]);
      p.inventory = inv;
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      socket.emit('toast', `Picked up ${allowed.name}.`);
    });

    socket.on('combat_attack', (data) => {
      if (!currentLobbyId || !data) return;
      const lobby = lobbies[currentLobbyId];
      const attacker = lobby.players.get(socket.id);
      if (!attacker || attacker.dead) return;
      if (lobby.playerApartmentOwner.has(socket.id)) {
        socket.emit('toast', 'Passive Zone: weapons are disabled inside Safehouse apartments.');
        return;
      }
      io.to(`lobby_${currentLobbyId}`).emit('combat_fx', {
        attackerId: socket.id,
        weapon: String(data.weapon || 'Glock').slice(0, 24),
        origin: data.origin,
        dir: data.dir,
      });
      if (data.targetPlayerId) {
        const target = lobby.players.get(String(data.targetPlayerId));
        if (!target || target.dead || target.id === attacker.id) return;
        if (lobby.playerApartmentOwner.has(target.id)) return;
        if (data.friendlyFireOff && attacker.gang && target.gang && attacker.gang.id === target.gang.id) return;
        let dmg = Math.min(35, Math.max(5, Number(data.damage) || 20));
        if (target.armor > 0) {
          const absorbed = Math.min(target.armor, Math.ceil(dmg * 0.6));
          target.armor -= absorbed;
          dmg -= absorbed;
        }
        target.health = Math.max(0, target.health - dmg);
        dbRun('UPDATE users SET health = ?, armor = ? WHERE id = ?', [
          target.health,
          target.armor,
          target.userId,
        ]);
        io.to(`lobby_${currentLobbyId}`).emit('player_damaged', {
          id: target.id,
          health: target.health,
          armor: target.armor,
          attackerId: attacker.id,
        });
        if (target.health <= 0) {
          target.dead = true;
          if (target.vehicleId) {
            const v = lobby.vehicles.get(target.vehicleId);
            if (v) {
              v.driverId = null;
              io.to(`lobby_${currentLobbyId}`).emit('vehicle_state', v);
            }
            target.vehicleId = null;
          }
          io.to(`lobby_${currentLobbyId}`).emit('kill_feed', {
            killer: attacker.username,
            victim: target.username,
            weapon: String(data.weapon || 'Glock').slice(0, 24),
          });
          const lid = currentLobbyId;
          setTimeout(() => {
            if (!lobbies[lid]?.players.has(target.id)) return;
            target.dead = false;
            target.health = 100;
            target.x = -55;
            target.y = 0;
            target.z = 85;
            dbRun('UPDATE users SET health = 100, x = -55, z = 85 WHERE id = ?', [target.userId]);
            io.to(`lobby_${lid}`).emit('player_respawned', {
              id: target.id,
              x: target.x,
              y: target.y,
              z: target.z,
              health: 100,
            });
          }, 5000);
        }
      }
    });

    socket.on('self_damage', ({ amount, reason }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p || p.dead || lobby.playerApartmentOwner.has(socket.id)) return;
      p.health = Math.max(0, p.health - Math.min(25, Math.max(1, Number(amount) || 8)));
      io.to(`lobby_${currentLobbyId}`).emit('player_damaged', {
        id: p.id,
        health: p.health,
        armor: p.armor,
      });
      if (p.health <= 0) {
        p.dead = true;
        io.to(`lobby_${currentLobbyId}`).emit('kill_feed', {
          killer: String(reason || 'Vice Beach').slice(0, 24),
          victim: p.username,
          weapon: 'Hazard',
        });
        const lid = currentLobbyId;
        setTimeout(() => {
          if (!lobbies[lid]?.players.has(p.id)) return;
          p.dead = false;
          p.health = 100;
          p.x = -55;
          p.y = 0;
          p.z = 85;
          io.to(`lobby_${lid}`).emit('player_respawned', {
            id: p.id,
            x: p.x,
            y: p.y,
            z: p.z,
            health: 100,
          });
        }, 5000);
      }
    });

    socket.on('robbery_complete', ({ businessId, success }) => {
      if (!currentLobbyId) return;
      const spec = ROBBERY_BY_ID.get(String(businessId || ''));
      if (!spec) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p) return;
      const now = Date.now();
      if (lobby.robberyCooldowns[businessId] && lobby.robberyCooldowns[businessId] > now) {
        socket.emit('toast', `${spec.name} was recently hit. Come back later.`);
        return;
      }
      lobby.robberyCooldowns[businessId] = now + 90_000;
      if (success) {
        dbRun('UPDATE users SET cash = cash + ? WHERE id = ?', [spec.reward, p.userId]);
        addTransaction(p.userId, 'robbery', spec.reward, `Heist: ${spec.name}`);
        p.cash += spec.reward;
        const prof = getUserSafeProfile(p.userId);
        if (prof) socket.emit('profile_sync', prof);
        io.to(`lobby_${currentLobbyId}`).emit(
          'toast',
          `${p.username} completed a heist at ${spec.name} (+$${spec.reward}).`
        );
      } else {
        const fine = 150;
        dbRun('UPDATE users SET cash = MAX(0, cash - ?) WHERE id = ?', [fine, p.userId]);
        addTransaction(p.userId, 'fine', -fine, `Failed heist bail: ${spec.name}`);
        const prof = getUserSafeProfile(p.userId);
        if (prof) socket.emit('profile_sync', prof);
        socket.emit('toast', `Heist failed at ${spec.name}. Paid $${fine} bail.`);
      }
    });

    socket.on('heist_enter', ({ poiId }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const poi = POIS.find((b) => b.id === String(poiId || '') && ['bank', 'gas', 'jewelry', 'museum'].includes(b.type));
      if (!p || !poi || p.dead) return;
      const now = Date.now();
      if (lobby.robberyCooldowns[poi.id] && lobby.robberyCooldowns[poi.id] > now) {
        const secs = Math.ceil((lobby.robberyCooldowns[poi.id] - now) / 1000);
        socket.emit('heist_enter_result', { ok: false, error: `${poi.name} is on cooldown (${secs}s).` });
        return;
      }
      lobby.activeHeists.set(socket.id, {
        poiId: poi.id,
        poiType: poi.type,
        poiName: poi.name,
        startedAt: now,
        vaultBlown: false,
        claimed: {},
        totalCash: 0,
      });
      socket.emit('heist_enter_result', { ok: true, poiId: poi.id });
    });

    socket.on('heist_plant_c4', () => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const session = lobby.activeHeists.get(socket.id);
      if (!p || !session || session.poiType !== 'bank' || session.vaultBlown) return;
      const user = dbGet<DbUserRow>('SELECT * FROM users WHERE id = ?', [p.userId]);
      if (!user) return;
      const inv = JSON.parse(user.inventory_json) as InventoryItem[];
      const c4Item = inv.find((i) => i.id === 'c4');
      if (!c4Item || c4Item.qty < 2) {
        socket.emit('heist_c4_planted', { ok: false, error: 'You need at least 2 C4 charges! Buy them at the shop.' });
        return;
      }
      c4Item.qty -= 2;
      if (c4Item.qty <= 0) {
        const idx = inv.indexOf(c4Item);
        if (idx >= 0) inv.splice(idx, 1);
      }
      dbRun('UPDATE users SET inventory_json = ? WHERE id = ?', [JSON.stringify(inv), p.userId]);
      p.inventory = inv;
      session.vaultBlown = true;
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      socket.emit('heist_c4_planted', { ok: true });
    });

    socket.on('heist_claim_source', ({ source, amount }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const session = lobby.activeHeists.get(socket.id);
      if (!p || !session || p.dead) return;
      const src = String(source || '');
      const cap = HEIST_CAPS[session.poiType]?.[src];
      if (!cap) return;
      if (src === 'vault' && !session.vaultBlown) {
        socket.emit('toast', 'Blow the vault door with 2 C4 charges first!');
        return;
      }
      const already = session.claimed[src] || 0;
      const remaining = Math.max(0, cap - already);
      if (remaining <= 0) return;
      const reqAmt = Math.floor(Number(amount) || 0);
      const granted = Math.max(0, Math.min(remaining, reqAmt > 0 ? reqAmt : remaining));
      if (granted <= 0) return;
      session.claimed[src] = already + granted;
      session.totalCash += granted;
      socket.emit('heist_bag_sync', { bagCash: session.totalCash, source: src, sourceClaimed: session.claimed[src], sourceCap: cap });
    });

    socket.on('heist_guard_hit', ({ damage }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p || p.dead || lobby.playerApartmentOwner.has(socket.id)) return;
      let dmg = Math.min(25, Math.max(1, Number(damage) || 8));
      if (p.armor > 0) {
        const absorbed = Math.min(p.armor, Math.ceil(dmg * 0.5));
        p.armor -= absorbed;
        dmg -= absorbed;
      }
      p.health = Math.max(0, p.health - dmg);
      dbRun('UPDATE users SET health = ?, armor = ? WHERE id = ?', [p.health, p.armor, p.userId]);
      io.to(`lobby_${currentLobbyId}`).emit('player_damaged', {
        id: p.id,
        health: p.health,
        armor: p.armor,
      });
      if (p.health <= 0) {
        p.dead = true;
        lobby.activeHeists.delete(socket.id);
        socket.emit('heist_bag_sync', { bagCash: 0 });
        io.to(`lobby_${currentLobbyId}`).emit('kill_feed', {
          killer: 'Security Guard',
          victim: p.username,
          weapon: 'Heist',
        });
        const lid = currentLobbyId;
        setTimeout(() => {
          if (!lobbies[lid]?.players.has(p.id)) return;
          p.dead = false;
          p.health = 100;
          p.x = -55;
          p.y = 0;
          p.z = 85;
          dbRun('UPDATE users SET health = 100, x = -55, z = 85 WHERE id = ?', [p.userId]);
          io.to(`lobby_${lid}`).emit('player_respawned', {
            id: p.id,
            x: p.x,
            y: p.y,
            z: p.z,
            health: 100,
          });
        }, 5000);
      }
    });

    socket.on('heist_complete', ({ escaped }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      const session = lobby.activeHeists.get(socket.id);
      if (!p || !session) return;
      lobby.activeHeists.delete(socket.id);
      if (escaped && session.totalCash > 0) {
        const payout = session.totalCash;
        dbRun('UPDATE users SET cash = cash + ? WHERE id = ?', [payout, p.userId]);
        addTransaction(p.userId, 'robbery', payout, `Heist: ${session.poiName}`);
        p.cash += payout;
        lobby.robberyCooldowns[session.poiId] = Date.now() + 90_000;
        const prof = getUserSafeProfile(p.userId);
        if (prof) socket.emit('profile_sync', prof);
        io.to(`lobby_${currentLobbyId}`).emit(
          'toast',
          `${p.username} escaped ${session.poiName} with $${payout.toLocaleString()}!`
        );
      }
      socket.emit('heist_bag_sync', { bagCash: 0 });
    });

    socket.on('capture_territory', ({ territoryId }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p || !p.gang) {
        socket.emit('toast', 'Join or create a gang to capture neighborhood territories.');
        return;
      }
      const terr = lobby.territories.find((t) => t.id === String(territoryId || ''));
      if (!terr) {
        socket.emit('toast', 'Only neighborhoods and streets can be claimed — not stores.');
        return;
      }
      if (terr.owner_gang_id === p.gang.id) {
        socket.emit('toast', `Your gang already controls ${terr.name} in this session.`);
        return;
      }
      const existing = lobby.territories.find((t) => t.owner_gang_id === p.gang!.id);
      if (existing) {
        socket.emit('toast', `Your gang already controls ${existing.name} in this session! Only 1 neighborhood or street per session.`);
        return;
      }
      terr.owner_gang_id = p.gang.id;
      terr.owner_gang_name = p.gang.name;
      terr.owner_color = p.gang.color;
      dbRun('UPDATE users SET cash = cash + 350 WHERE id = ?', [p.userId]);
      addTransaction(p.userId, 'gang', 350, `Captured ${terr.name}`);
      io.to(`lobby_${currentLobbyId}`).emit('territories_updated', lobby.territories);
      const prof = getUserSafeProfile(p.userId);
      if (prof) socket.emit('profile_sync', prof);
      io.to(`lobby_${currentLobbyId}`).emit('toast', `${p.gang.name} claimed ${terr.name} (+$350).`);
    });

    // --- SAFEHOUSE APARTMENT (INVITE-ONLY + PASSIVE) ---
    socket.on('apartment_enter', ({ ownerUserId } = {}) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const p = lobby.players.get(socket.id);
      if (!p) return;
      const requestedOwnerId = Number(ownerUserId) > 0 ? Math.floor(Number(ownerUserId)) : p.userId;
      if (requestedOwnerId !== p.userId) {
        const allowed = lobby.apartmentGuests.get(requestedOwnerId);
        if (!allowed || !allowed.has(p.userId)) {
          socket.emit('toast', 'Invite-only Safehouse. Only the owner or invited guests can enter.');
          return;
        }
      }
      lobby.playerApartmentOwner.set(socket.id, requestedOwnerId);
      const ownerRow = dbGet<{ username: string }>('SELECT username FROM users WHERE id = ?', [requestedOwnerId]);
      socket.emit('apartment_entered', {
        ownerUserId: requestedOwnerId,
        ownerUsername: ownerRow?.username || p.username,
        isOwner: requestedOwnerId === p.userId,
      });
    });

    socket.on('apartment_invite', ({ username }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const host = lobby.players.get(socket.id);
      if (!host) return;
      const cleanName = String(username || '').trim();
      if (!cleanName) {
        socket.emit('toast', 'Enter a player username to invite.');
        return;
      }
      let target: LivePlayerState | null = null;
      for (const candidate of lobby.players.values()) {
        if (candidate.username.toLowerCase() === cleanName.toLowerCase()) {
          target = candidate;
          break;
        }
      }
      if (!target || target.userId === host.userId) {
        socket.emit('toast', `Player "${cleanName}" is not online in this lobby.`);
        return;
      }
      let guestSet = lobby.apartmentGuests.get(host.userId);
      if (!guestSet) {
        guestSet = new Set();
        lobby.apartmentGuests.set(host.userId, guestSet);
      }
      guestSet.add(target.userId);
      io.to(target.id).emit('apartment_invite_received', {
        ownerUserId: host.userId,
        ownerUsername: host.username,
      });
      socket.emit('toast', `Invited ${target.username} to your Safehouse!`);
    });

    socket.on('apartment_respond', ({ ownerUserId, accept }) => {
      if (!currentLobbyId) return;
      const lobby = lobbies[currentLobbyId];
      const guest = lobby.players.get(socket.id);
      if (!guest) return;
      const oid = Math.floor(Number(ownerUserId));
      const allowed = lobby.apartmentGuests.get(oid);
      if (!accept) {
        socket.emit('toast', 'Declined Safehouse invite.');
        return;
      }
      if (!allowed || !allowed.has(guest.userId)) {
        socket.emit('toast', 'Safehouse invite expired or invalid.');
        return;
      }
      lobby.playerApartmentOwner.set(socket.id, oid);
      const ownerRow = dbGet<{ username: string }>('SELECT username FROM users WHERE id = ?', [oid]);
      socket.emit('apartment_entered', {
        ownerUserId: oid,
        ownerUsername: ownerRow?.username || 'Host',
        isOwner: false,
      });
    });

    socket.on('apartment_leave', () => {
      if (!currentLobbyId) return;
      lobbies[currentLobbyId].playerApartmentOwner.delete(socket.id);
    });

    socket.on('chat_message', ({ text }) => {
      if (!currentLobbyId) return;
      const sender = lobbies[currentLobbyId].players.get(socket.id);
      if (!sender) return;
      const clean = sanitizeProfanity(String(text || '').trim().slice(0, 180));
      if (!clean) return;
      const blockedBy = dbAll<{ blocker_id: number }>('SELECT blocker_id FROM blocks WHERE blocked_id = ?', [
        sender.userId,
      ]).map((r) => r.blocker_id);
      for (const [sid, recipient] of lobbies[currentLobbyId].players.entries()) {
        if (!blockedBy.includes(recipient.userId)) {
          io.to(sid).emit('chat_message', {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sender: sender.username,
            gang: sender.gang ? `[${sender.gang.name}]` : '',
            gangColor: sender.gang?.color || '#ffffff',
            text: clean,
          });
        }
      }
    });

    socket.on('leave_lobby', () => leaveCurrentLobby());
    socket.on('disconnect', () => leaveCurrentLobby());
  });

  // Smooth, realistic morning -> midday -> sunset -> night cycle (~22 min full 24h cycle)
  const weathers = ['sunny', 'sunny', 'sunny', 'rain', 'sunny'];
  setInterval(() => {
    for (const id of LOBBY_IDS) {
      const l = lobbies[id];
      l.timeOfDay = (l.timeOfDay + 0.018) % 24;
      if (Math.random() < 0.002) l.weather = weathers[Math.floor(Math.random() * weathers.length)];
      if (l.players.size > 0) {
        io.to(`lobby_${id}`).emit('world_env', { timeOfDay: l.timeOfDay, weather: l.weather });
      }
    }
  }, 1000);

  // Mount Vite middleware in dev or serve built SPA in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Vice Beach Online server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
