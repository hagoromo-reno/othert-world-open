import { CharacterAppearance } from '../types/game';

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  gender: 'adventurer',
  skinColor: '#e0ac69',
  hairStyle: 'spiky',
  hairColor: '#2b1d0c',
  shirtColor: '#1e3a8a',
  pantsColor: '#374151',
  armorStyle: 'leather',
  hasCape: true,
  capeColor: '#b91c1c',
  hasBackpack: true,
  backpackColor: '#78350f',
  heldTool: 'pickaxe',
  headgear: 'none',
  scale: 1.0,
};

export const CHARACTER_PRESETS: Array<{
  id: string;
  name: string;
  description: string;
  icon: string;
  appearance: CharacterAppearance;
}> = [
  {
    id: 'adventurer',
    name: 'Desbravador Lendário',
    description: 'Equilibrado e pronto para explorar todos os biomas selvagens.',
    icon: '🧭',
    appearance: {
      gender: 'adventurer',
      skinColor: '#e0ac69',
      hairStyle: 'spiky',
      hairColor: '#2b1d0c',
      shirtColor: '#1e3a8a',
      pantsColor: '#374151',
      armorStyle: 'leather',
      hasCape: true,
      capeColor: '#b91c1c',
      hasBackpack: true,
      backpackColor: '#78350f',
      heldTool: 'pickaxe',
      headgear: 'none',
      scale: 1.0,
    },
  },
  {
    id: 'paladin',
    name: 'Paladino Sagrado',
    description: 'Armadura pesada de placas de ferro e espada empunhada com honra.',
    icon: '🛡️',
    appearance: {
      gender: 'warrior',
      skinColor: '#f5d0b0',
      hairStyle: 'helmet',
      hairColor: '#d4af37',
      shirtColor: '#94a3b8',
      pantsColor: '#475569',
      armorStyle: 'iron_plate',
      hasCape: true,
      capeColor: '#1d4ed8',
      hasBackpack: false,
      backpackColor: '#475569',
      heldTool: 'sword',
      headgear: 'crown',
      scale: 1.05,
    },
  },
  {
    id: 'ranger',
    name: 'Guardião da Floresta',
    description: 'Mestre da sobrevivência, corte de árvores e rastreamento de feras.',
    icon: '🏹',
    appearance: {
      gender: 'adventurer',
      skinColor: '#d8a47f',
      hairStyle: 'braids',
      hairColor: '#78350f',
      shirtColor: '#15803d',
      pantsColor: '#292524',
      armorStyle: 'leather',
      hasCape: false,
      capeColor: '#166534',
      hasBackpack: true,
      backpackColor: '#854d0e',
      heldTool: 'axe',
      headgear: 'bandana',
      scale: 1.0,
    },
  },
  {
    id: 'mage',
    name: 'Arquimaga Arcana',
    description: 'Canalizadora das forças cósmicas com cajado e manto ancestral.',
    icon: '🔮',
    appearance: {
      gender: 'mage',
      skinColor: '#fce7f3',
      hairStyle: 'long',
      hairColor: '#c084fc',
      shirtColor: '#581c87',
      pantsColor: '#3b0764',
      armorStyle: 'cloth',
      hasCape: true,
      capeColor: '#7e22ce',
      hasBackpack: false,
      backpackColor: '#581c87',
      heldTool: 'staff',
      headgear: 'none',
      scale: 0.95,
    },
  },
  {
    id: 'dragon_knight',
    name: 'Cavaleiro Dracônico',
    description: 'Forjado no calor dos vulcões com escamas de dragão vermelho.',
    icon: '🐉',
    appearance: {
      gender: 'warrior',
      skinColor: '#8c593e',
      hairStyle: 'spiky',
      hairColor: '#ef4444',
      shirtColor: '#991b1b',
      pantsColor: '#1c1917',
      armorStyle: 'dragon_armor',
      hasCape: true,
      capeColor: '#f97316',
      hasBackpack: false,
      backpackColor: '#7f1d1d',
      heldTool: 'sword',
      headgear: 'horns',
      scale: 1.1,
    },
  },
  {
    id: 'angler',
    name: 'Pescador Ancestral',
    description: 'Especialista em recifes e monstros marinhos abissais.',
    icon: '🎣',
    appearance: {
      gender: 'adventurer',
      skinColor: '#ffddbb',
      hairStyle: 'ponytail',
      hairColor: '#1c1917',
      shirtColor: '#0284c7',
      pantsColor: '#0f172a',
      armorStyle: 'cloth',
      hasCape: false,
      capeColor: '#0369a1',
      hasBackpack: true,
      backpackColor: '#075985',
      heldTool: 'fishing_rod',
      headgear: 'none',
      scale: 1.0,
    },
  },
];

export const COLOR_PALETTES = {
  skins: [
    '#fce7f3', // Pale / Fairy
    '#f5d0b0', // Light
    '#ffddbb', // Peach
    '#e0ac69', // Tan / Gold
    '#d8a47f', // Warm Honey
    '#8c593e', // Bronze / Deep Tan
    '#513324', // Rich Ebony
    '#6ee7b7', // Mystic Elf / Greenish
  ],
  hairs: [
    '#171717', // Jet Black
    '#2b1d0c', // Dark Brown
    '#78350f', // Chestnut
    '#d97706', // Golden Blonde
    '#ef4444', // Fiery Red
    '#c084fc', // Arcane Violet
    '#38bdf8', // Frost Blue
    '#f5f5f5', // Silver Platinum
  ],
  shirts: [
    '#1e3a8a', // Deep Royal Blue
    '#15803d', // Forest Emerald
    '#b91c1c', // Crimson Red
    '#d97706', // Amber Gold
    '#581c87', // Mystic Purple
    '#0f172a', // Obsidian Black
    '#f8fafc', // Pure White
    '#ea580c', // Volcanic Orange
  ],
  pants: [
    '#1e293b', // Slate Dark
    '#374151', // Charcoal
    '#78350f', // Leather Brown
    '#1c1917', // Pitch Stone
    '#14532d', // Dark Forest
    '#1e1b4b', // Midnight Indigo
  ],
  capes: [
    '#b91c1c', // Royal Crimson
    '#1d4ed8', // Sapphire Blue
    '#15803d', // Forest Green
    '#7e22ce', // Arcane Amethyst
    '#d97706', // Sun Gold
    '#0f172a', // Shadow Black
    '#f97316', // Fiery Orange
  ],
};
