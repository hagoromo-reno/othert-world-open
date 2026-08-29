import React, { useState } from 'react';
import {
  BookOpen,
  X,
  Search,
  Shield,
  Swords,
  Heart,
  Zap,
  Footprints,
  Compass,
  Sparkles,
  Info,
  Layers,
  ChevronRight,
  Flame,
  Award,
} from 'lucide-react';
import { ALL_DINO_SPECIES_LIST, ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';
import { DinoDiet, DinoSpeciesConfig } from '../../types/dinosaur';

interface ArkDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSpeciesId?: string;
}

export const ArkDossierModal: React.FC<ArkDossierModalProps> = ({
  isOpen,
  onClose,
  initialSpeciesId,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialSpeciesId || 't_rex');
  const [searchTerm, setSearchTerm] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | DinoDiet>('all');

  if (!isOpen) return null;

  const currentDino = ARK_ISLAND_DINOSAURS[selectedId] || ARK_ISLAND_DINOSAURS.t_rex;

  const filteredList = ALL_DINO_SPECIES_LIST.filter((dino) => {
    const matchesSearch =
      dino.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dino.scientificName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDiet = dietFilter === 'all' || dino.diet === dietFilter;
    return matchesSearch && matchesDiet;
  });

  const getTemperamentBadge = (temp: string) => {
    switch (temp) {
      case 'aggressive':
      case 'pack_hunter':
        return 'bg-red-950/80 border-red-500/60 text-red-300';
      case 'defensive':
      case 'territorial':
        return 'bg-amber-950/80 border-amber-500/60 text-amber-300';
      default:
        return 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300';
    }
  };

  const getDietIcon = (diet: DinoDiet) => {
    switch (diet) {
      case 'carnivore':
        return { emoji: '🥩', label: 'Carnívoro', color: 'text-red-400' };
      case 'piscivore':
        return { emoji: '🐟', label: 'Piscívoro', color: 'text-cyan-400' };
      case 'herbivore':
        return { emoji: '🌿', label: 'Herbívoro', color: 'text-emerald-400' };
      default:
        return { emoji: '🌾', label: 'Onívoro', color: 'text-amber-400' };
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-5xl h-[92vh] max-h-[850px] bg-stone-900 border-2 border-amber-700/60 rounded-2xl shadow-2xl overflow-hidden flex flex-col font-sans">
        {/* Vintage Explorer Header */}
        <div className="px-5 py-3.5 bg-stone-950 border-b border-amber-900/40 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-900/30 border border-amber-600/50 flex items-center justify-center text-amber-400 shadow-inner">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-amber-200 uppercase tracking-wider">
                  Dossiê de Helena — Espécies de The Island
                </h2>
                <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full font-bold">
                  {ALL_DINO_SPECIES_LIST.length} Espécies Base
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Anotações de campo zoológicas, temperamento selvagem e guias de sobrevivência
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-stone-800/80 hover:bg-stone-700 text-stone-300 flex items-center justify-center border border-stone-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body: Sidebar (List) + Dossier Sheet */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Left Sidebar: Filterable Dino List */}
          <div className="w-full md:w-80 bg-stone-950/60 border-r border-amber-900/30 flex flex-col h-1/3 md:h-full">
            {/* Search & Filter bar */}
            <div className="p-3 border-b border-stone-800/80 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar espécie..."
                  className="w-full pl-9 pr-3 py-1.5 bg-stone-900 border border-stone-700/80 rounded-xl text-xs text-stone-200 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Diet filter pills */}
              <div className="flex gap-1 overflow-x-auto pb-1 text-[11px]">
                {(['all', 'carnivore', 'herbivore', 'piscivore'] as const).map((diet) => (
                  <button
                    key={diet}
                    onClick={() => setDietFilter(diet)}
                    className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap transition cursor-pointer ${
                      dietFilter === diet
                        ? 'bg-amber-500 text-stone-950 shadow-sm'
                        : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
                    }`}
                  >
                    {diet === 'all'
                      ? 'Todos'
                      : diet === 'carnivore'
                      ? '🥩 Carnívoros'
                      : diet === 'herbivore'
                      ? '🌿 Herbívoros'
                      : '🐟 Piscívoros'}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable list */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
              {filteredList.map((dino) => {
                const isSelected = dino.id === selectedId;
                const diet = getDietIcon(dino.diet);
                return (
                  <button
                    key={dino.id}
                    onClick={() => setSelectedId(dino.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-amber-950/40 border-amber-500/80 shadow-md shadow-amber-950/50'
                        : 'bg-stone-900/40 border-stone-800/80 hover:bg-stone-800/40 text-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shadow-inner"
                        style={{ backgroundColor: `${dino.primaryColor}33`, borderColor: dino.primaryColor }}
                      >
                        <span>{diet.emoji}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-stone-100 truncate">{dino.name}</div>
                        <div className="text-[10px] text-stone-400 italic truncate">{dino.scientificName}</div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-amber-400' : 'text-stone-600'}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Area: Vintage Parchment ARK Dossier Sheet */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-stone-900/90 flex flex-col justify-between custom-scrollbar">
            <div className="space-y-5">
              {/* Dossier Header Box */}
              <div className="bg-stone-950 border border-amber-800/40 rounded-2xl p-4 sm:p-5 relative overflow-hidden shadow-xl">
                {/* Background decorative watermark */}
                <div className="absolute right-3 top-3 opacity-10 text-amber-500 pointer-events-none font-serif text-8xl font-black">
                  ARK
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest font-extrabold text-amber-400 bg-amber-950/70 border border-amber-700/50 px-2 py-0.5 rounded-md">
                      Dossiê Oficial • {currentDino.dossier.period}
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black text-amber-100 tracking-wide mt-1">
                      {currentDino.name}
                    </h1>
                    <p className="text-xs text-amber-300/80 italic font-serif">
                      {currentDino.scientificName}
                    </p>
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap gap-2">
                    <span className={`text-[11px] font-bold px-3 py-1 rounded-xl border ${getTemperamentBadge(currentDino.temperament)}`}>
                      {currentDino.dossier.temperamentStr}
                    </span>
                    <span className="text-[11px] font-bold px-3 py-1 rounded-xl bg-stone-800 border border-stone-700 text-stone-200">
                      {getDietIcon(currentDino.diet).emoji} {currentDino.dossier.dietStr}
                    </span>
                  </div>
                </div>

                {/* Base Attributes Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-stone-800">
                  <div className="bg-stone-900/80 p-2 rounded-xl border border-stone-800 flex items-center gap-2">
                    <Heart className="w-4 h-4 text-emerald-400" />
                    <div>
                      <div className="text-[9px] text-stone-400 font-bold uppercase">Vida Base</div>
                      <div className="text-xs font-black text-stone-100">{currentDino.baseHp} HP</div>
                    </div>
                  </div>

                  <div className="bg-stone-900/80 p-2 rounded-xl border border-stone-800 flex items-center gap-2">
                    <Swords className="w-4 h-4 text-red-400" />
                    <div>
                      <div className="text-[9px] text-stone-400 font-bold uppercase">Dano Base</div>
                      <div className="text-xs font-black text-stone-100">{currentDino.baseAttack} DMG</div>
                    </div>
                  </div>

                  <div className="bg-stone-900/80 p-2 rounded-xl border border-stone-800 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-400" />
                    <div>
                      <div className="text-[9px] text-stone-400 font-bold uppercase">Defesa</div>
                      <div className="text-xs font-black text-stone-100">{currentDino.baseDefense} ARM</div>
                    </div>
                  </div>

                  <div className="bg-stone-900/80 p-2 rounded-xl border border-stone-800 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-purple-400" />
                    <div>
                      <div className="text-[9px] text-stone-400 font-bold uppercase">Torpor Máx</div>
                      <div className="text-xs font-black text-stone-100">{currentDino.torporThreshold}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Helena's Field Notes */}
              <div className="space-y-3 font-serif">
                {/* Wild Behavior */}
                <div className="bg-stone-950/70 p-4 rounded-2xl border border-stone-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-400 font-sans font-bold text-xs uppercase tracking-wider">
                    <Footprints className="w-4 h-4" />
                    <span>Comportamento Selvagem & Hábitat</span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                    {currentDino.dossier.wildBehavior}
                  </p>
                </div>

                {/* Domesticated / Utility */}
                <div className="bg-stone-950/70 p-4 rounded-2xl border border-stone-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-400 font-sans font-bold text-xs uppercase tracking-wider">
                    <Award className="w-4 h-4" />
                    <span>Domesticação & Utilidade para a Tribo</span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                    {currentDino.dossier.tamingNotes}
                  </p>
                  <div className="mt-2 text-[11px] font-sans text-stone-400 bg-stone-900 p-2 rounded-xl border border-stone-800/80">
                    <span className="font-bold text-amber-300">Alimentos favoritos para doma: </span>
                    {currentDino.tamingFood.join(' • ')}
                  </div>
                </div>

                {/* Drops & Resources */}
                <div className="bg-stone-950/70 p-4 rounded-2xl border border-stone-800 space-y-2">
                  <div className="flex items-center gap-2 text-cyan-400 font-sans font-bold text-xs uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>Espólios & Recursos Coletáveis</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentDino.drops.map((drop, idx) => (
                      <span
                        key={idx}
                        className="text-xs font-sans font-semibold bg-stone-900 border border-cyan-800/50 text-cyan-200 px-3 py-1.5 rounded-xl shadow-sm"
                      >
                        📦 {drop.itemName} ({Math.round(drop.chance * 100)}%)
                      </span>
                    ))}
                  </div>
                </div>

                {/* Helena Quote */}
                <blockquote className="p-3 bg-amber-950/30 border-l-4 border-amber-500 rounded-r-xl italic text-xs text-amber-200">
                  "{currentDino.dossier.quote}"
                  <span className="block font-sans not-italic font-bold text-[10px] text-amber-400/70 mt-1">
                    — Helena Walker, Pesquisadora da Ilha
                  </span>
                </blockquote>
              </div>
            </div>

            {/* Bottom Close Button */}
            <div className="mt-6 pt-3 border-t border-stone-800 flex justify-end">
              <button
                onClick={onClose}
                className="py-2 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-black text-xs transition cursor-pointer shadow-lg"
              >
                Fechar Dossiê
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
