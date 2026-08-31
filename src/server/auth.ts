import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { UserProfile, CharacterAppearance, SkillType } from '../types/game';

export interface StoredUserAccount {
  uid: string;
  username: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
  lastLoginAt: number;
  profile: UserProfile;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS = new Map<string, { uid: string; expiresAt: number }>();

// Ensure data folder exists
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (err) {
  console.error('[Auth] Failed to create data directory:', err);
}

function loadUsers(): Map<string, StoredUserAccount> {
  const users = new Map<string, StoredUserAccount>();
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, 'utf8');
      const list: StoredUserAccount[] = JSON.parse(raw);
      list.forEach((u) => {
        users.set(u.uid, u);
      });
    }
  } catch (err) {
    console.error('[Auth] Error reading users.json:', err);
  }
  return users;
}

function saveUsers(users: Map<string, StoredUserAccount>) {
  try {
    const list = Array.from(users.values());
    const temp = `${USERS_FILE}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(list, null, 2), 'utf8');
    fs.renameSync(temp, USERS_FILE);
  } catch (err) {
    console.error('[Auth] Error saving users.json:', err);
  }
}

const usersCache = loadUsers();

function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export const DEFAULT_INITIAL_SKILLS: Record<SkillType, { xp: number; level: number }> = {
  woodcutting: { xp: 0, level: 1 },
  mining: { xp: 0, level: 1 },
  fishing: { xp: 0, level: 1 },
  foraging: { xp: 0, level: 1 },
  hunting: { xp: 0, level: 1 },
  smithing: { xp: 0, level: 1 },
  crafting: { xp: 0, level: 1 },
  cooking: { xp: 0, level: 1 },
  alchemy: { xp: 0, level: 1 },
  combat: { xp: 0, level: 1 },
  stealth: { xp: 0, level: 1 },
};

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  gender: 'adventurer',
  skinColor: '#dca885',
  hairStyle: 'spiky',
  hairColor: '#4a2c11',
  shirtColor: '#2b5329',
  pantsColor: '#3d2e1e',
  armorStyle: 'leather',
  hasCape: true,
  capeColor: '#7f1d1d',
  hasBackpack: true,
  backpackColor: '#5c4033',
  heldTool: 'pickaxe',
  headgear: 'none',
  scale: 1.0,
};

export function registerUser(params: {
  username: string;
  email: string;
  password: string;
  repeatPassword: string;
  selectedClass?: string;
  initialLat?: number;
  initialLng?: number;
}): { success: boolean; error?: string; token?: string; user?: UserProfile } {
  const username = params.username.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;
  const repeatPassword = params.repeatPassword;

  if (!username || username.length < 3) {
    return { success: false, error: 'O nome de usuário deve ter pelo menos 3 caracteres.' };
  }
  if (!email || !email.includes('@') || !email.includes('.')) {
    return { success: false, error: 'Email inválido.' };
  }
  if (!password || password.length < 6) {
    return { success: false, error: 'A senha deve ter no mínimo 6 caracteres.' };
  }
  if (password !== repeatPassword) {
    return { success: false, error: 'As senhas não coincidem. Digite novamente.' };
  }

  // Check unique username & email
  for (const existing of usersCache.values()) {
    if (existing.username.toLowerCase() === username.toLowerCase()) {
      return { success: false, error: 'Este nome de usuário já está em uso.' };
    }
    if (existing.email.toLowerCase() === email) {
      return { success: false, error: 'Este email já está cadastrado.' };
    }
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const uid = 'usr_' + crypto.randomBytes(8).toString('hex');
  const now = Date.now();

  const lat = Number.isFinite(params.initialLat) ? Number(params.initialLat) : -23.5874;
  const lng = Number.isFinite(params.initialLng) ? Number(params.initialLng) : -46.6576;
  const avatarUrl = `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(username)}&backgroundColor=b6e3f4,c0aede,d1d4f9`;

  const newProfile: UserProfile = {
    uid,
    email,
    displayName: username,
    avatarUrl,
    isGoogleAuth: false,
    createdAt: now,
    title: 'Desbravador do Mundo',
    gold: 500,
    hp: 120,
    maxHp: 120,
    stamina: 100,
    maxStamina: 100,
    skills: { ...DEFAULT_INITIAL_SKILLS },
    inventory: [
      {
        item: {
          id: 'tool_bronze_pick',
          name: 'Picareta de Bronze',
          description: 'Uma picareta simples para minerar minérios.',
          category: 'tool',
          rarity: 'common',
          icon: 'Pickaxe',
          value: 25,
          stackable: false,
          equipSlot: 'tool',
        },
        quantity: 1,
      },
      {
        item: {
          id: 'weapon_bronze_sword',
          name: 'Espada de Bronze',
          description: 'Uma lâmina afiada para defesa contra feras.',
          category: 'weapon',
          rarity: 'common',
          icon: 'Sword',
          value: 35,
          stackable: false,
          equipSlot: 'weapon',
          stats: { attack: 12 },
        },
        quantity: 1,
      },
      {
        item: {
          id: 'food_cooked_trout',
          name: 'Truta Assada',
          description: 'Restaura vida e estamina.',
          category: 'consumable',
          rarity: 'common',
          icon: 'Fish',
          value: 10,
          stackable: true,
          effects: { heal: 30, stamina: 25 },
        },
        quantity: 5,
      },
      {
        item: {
          id: 'potion_healing',
          name: 'Poção de Cura Menor',
          description: 'Restaura vida rapidamente.',
          category: 'consumable',
          rarity: 'common',
          icon: 'Sparkles',
          value: 20,
          stackable: true,
          effects: { heal: 50 },
        },
        quantity: 2,
      },
    ],
    equipment: {
      weapon: {
        id: 'weapon_bronze_sword',
        name: 'Espada de Bronze',
        description: 'Uma lâmina afiada.',
        category: 'weapon',
        rarity: 'common',
        icon: 'Sword',
        value: 35,
        stackable: false,
      },
      tool: {
        id: 'tool_bronze_pick',
        name: 'Picareta de Bronze',
        description: 'Ferramenta de mineração.',
        category: 'tool',
        rarity: 'common',
        icon: 'Pickaxe',
        value: 25,
        stackable: false,
      },
      chest: {
        id: 'armor_leather_tunic',
        name: 'Túnica de Couro',
        description: 'Proteção leve.',
        category: 'armor',
        rarity: 'common',
        icon: 'Shield',
        value: 40,
        stackable: false,
      },
    },
    stats: {
      nodesGathered: 0,
      itemsCrafted: 0,
      dungeonsCleared: 0,
      monstersSlain: 0,
      goldEarnedFromTrades: 0,
      distanceWalkedMeters: 0,
    },
    location: {
      lat,
      lng,
      accuracy: 10,
      heading: 0,
    },
    appearance: DEFAULT_CHARACTER_APPEARANCE,
    unlockedWaypoints: [],
  };

  const account: StoredUserAccount = {
    uid,
    username,
    email,
    passwordHash,
    salt,
    createdAt: now,
    lastLoginAt: now,
    profile: newProfile,
  };

  usersCache.set(uid, account);
  saveUsers(usersCache);

  const token = generateToken();
  SESSIONS.set(token, { uid, expiresAt: now + 30 * 24 * 60 * 60 * 1000 }); // 30 days

  return { success: true, token, user: newProfile };
}

export function loginUser(
  identifier: string,
  password: string
): { success: boolean; error?: string; token?: string; user?: UserProfile } {
  const cleanId = identifier.trim().toLowerCase();
  let targetAccount: StoredUserAccount | undefined;

  for (const account of usersCache.values()) {
    if (account.username.toLowerCase() === cleanId || account.email.toLowerCase() === cleanId) {
      targetAccount = account;
      break;
    }
  }

  if (!targetAccount) {
    return { success: false, error: 'Usuário ou email não encontrado.' };
  }

  const hash = hashPassword(password, targetAccount.salt);
  if (hash !== targetAccount.passwordHash) {
    return { success: false, error: 'Senha incorreta.' };
  }

  const now = Date.now();
  targetAccount.lastLoginAt = now;
  saveUsers(usersCache);

  const token = generateToken();
  SESSIONS.set(token, { uid: targetAccount.uid, expiresAt: now + 30 * 24 * 60 * 60 * 1000 });

  return { success: true, token, user: targetAccount.profile };
}

export function getUserByToken(token: string): UserProfile | null {
  if (!token) return null;
  const session = SESSIONS.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    SESSIONS.delete(token);
    return null;
  }
  const account = usersCache.get(session.uid);
  return account ? account.profile : null;
}

export function updateUserProfile(uid: string, updatedProfile: Partial<UserProfile>): boolean {
  const account = usersCache.get(uid);
  if (!account) return false;

  account.profile = {
    ...account.profile,
    ...updatedProfile,
    uid: account.uid, // preserve canonical uid
  };

  saveUsers(usersCache);
  return true;
}

export function logoutToken(token: string) {
  SESSIONS.delete(token);
}
