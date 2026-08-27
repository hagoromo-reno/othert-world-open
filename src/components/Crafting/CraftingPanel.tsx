import React, { useState } from 'react';
import {
  Hammer,
  Scissors,
  UtensilsCrossed,
  FlaskConical,
  Flame,
  CheckCircle2,
  Lock,
  Sparkles,
  Layers,
  ChevronRight,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { CRAFTING_RECIPES, ITEMS_DATABASE } from '../../data/gameData';
import { CraftingRecipe, SkillType } from '../../types/game';

export const CraftingPanel: React.FC = () => {
  const { user, craftItem } = useGame();
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<SkillType | 'all'>('all');
  const [craftQuantity, setCraftQuantity] = useState<number>(1);
  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe>(CRAFTING_RECIPES[0]);

  if (!user) return null;

  const filteredRecipes = CRAFTING_RECIPES.filter((r) =>
    selectedSkillFilter === 'all' ? true : r.skill === selectedSkillFilter
  );

  const getIngredientCount = (itemId: string) => {
    return user.inventory.find((s) => s.item.id === itemId)?.quantity || 0;
  };

  const canCraftRecipe = (recipe: CraftingRecipe, qty: number = 1) => {
    const userLevel = user.skills[recipe.skill]?.level || 1;
    if (userLevel < recipe.levelReq) return false;
    for (const ing of recipe.ingredients) {
      if (getIngredientCount(ing.itemId) < ing.quantity * qty) return false;
    }
    return true;
  };

  const getMaxCraftable = (recipe: CraftingRecipe) => {
    let max = 999;
    for (const ing of recipe.ingredients) {
      const have = getIngredientCount(ing.itemId);
      const possible = Math.floor(have / ing.quantity);
      if (possible < max) max = possible;
    }
    return Math.max(1, max);
  };

  const outputItem = selectedRecipe ? ITEMS_DATABASE[selectedRecipe.outputItemId] : null;

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto p-4 space-y-4 text-stone-100 overflow-y-auto">
      {/* Header & Filter Tabs */}
      <div className="bg-stone-900/90 border-2 border-amber-800/60 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-extrabold font-medieval text-amber-400">Oficina & Forja Primitiva</h2>
            <p className="text-xs text-stone-400">Funda metais, forje armas, cozinhe alimentos e destile poções.</p>
          </div>

          <div className="flex items-center gap-2 bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800 text-xs text-amber-400 font-mono">
            <Sparkles className="w-3.5 h-3.5" /> Itens Criados: {user.stats.itemsCrafted}
          </div>
        </div>

        {/* Categories Bar */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedSkillFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              selectedSkillFilter === 'all'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'bg-stone-950 border border-stone-800 text-stone-300 hover:border-stone-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Todas as Receitas
          </button>
          <button
            onClick={() => setSelectedSkillFilter('smithing')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              selectedSkillFilter === 'smithing'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'bg-stone-950 border border-stone-800 text-stone-300 hover:border-stone-700'
            }`}
          >
            <Hammer className="w-3.5 h-3.5 text-yellow-400" /> Ferraria
          </button>
          <button
            onClick={() => setSelectedSkillFilter('crafting')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              selectedSkillFilter === 'crafting'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'bg-stone-950 border border-stone-800 text-stone-300 hover:border-stone-700'
            }`}
          >
            <Scissors className="w-3.5 h-3.5 text-purple-400" /> Manufatura & Couro
          </button>
          <button
            onClick={() => setSelectedSkillFilter('cooking')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              selectedSkillFilter === 'cooking'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'bg-stone-950 border border-stone-800 text-stone-300 hover:border-stone-700'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-orange-400" /> Culinária
          </button>
          <button
            onClick={() => setSelectedSkillFilter('alchemy')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              selectedSkillFilter === 'alchemy'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'bg-stone-950 border border-stone-800 text-stone-300 hover:border-stone-700'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 text-cyan-400" /> Alquimia
          </button>
        </div>
      </div>

      {/* Main Grid: Recipe List + Recipe Details Inspector */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
        {/* Recipes Catalog */}
        <div className="md:col-span-6 space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {filteredRecipes.map((recipe) => {
            const outItem = ITEMS_DATABASE[recipe.outputItemId];
            const isSelected = selectedRecipe?.id === recipe.id;
            const userLevel = user.skills[recipe.skill]?.level || 1;
            const hasLevel = userLevel >= recipe.levelReq;
            const canCraft = canCraftRecipe(recipe, 1);

            return (
              <button
                key={recipe.id}
                onClick={() => {
                  setSelectedRecipe(recipe);
                  setCraftQuantity(1);
                }}
                className={`w-full p-3 rounded-xl border text-left transition flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-amber-950/70 border-amber-500 shadow-md shadow-amber-950/40'
                    : 'bg-stone-900/80 hover:bg-stone-800/90 border-stone-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-stone-950 border border-stone-800 flex items-center justify-center text-lg shadow">
                    {recipe.skill === 'smithing' && '🔨'}
                    {recipe.skill === 'crafting' && '✂️'}
                    {recipe.skill === 'cooking' && '🍖'}
                    {recipe.skill === 'alchemy' && '🧪'}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-stone-200 block">{recipe.name}</span>
                    <span className="text-[10px] text-stone-400">
                      {recipe.category} • +{recipe.xpReward} XP
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!hasLevel ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-rose-950/80 border border-rose-800 text-rose-300 font-medium flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> Nvl {recipe.levelReq}
                    </span>
                  ) : canCraft ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-800 text-emerald-300 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-2.5 h-2.5" /> Pronto
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-950 border border-stone-800 text-stone-400">
                      Falta Item
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-stone-600" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Recipe Workshop Console */}
        {selectedRecipe && outputItem && (
          <div className="md:col-span-6 bg-stone-900/90 border border-amber-800/50 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
            <div className="space-y-4">
              {/* Product Card Header */}
              <div className="p-3.5 rounded-xl bg-stone-950 border border-stone-800 flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl bg-stone-900 border border-amber-500/40 flex items-center justify-center text-2xl shadow-inner flex-shrink-0">
                  {selectedRecipe.skill === 'smithing' && '⚔️'}
                  {selectedRecipe.skill === 'crafting' && '🛡️'}
                  {selectedRecipe.skill === 'cooking' && '🍲'}
                  {selectedRecipe.skill === 'alchemy' && '🧪'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-amber-300 font-medieval truncate">
                      {outputItem.name}
                    </h3>
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400">
                      {outputItem.rarity}
                    </span>
                  </div>
                  <p className="text-xs text-stone-400 mt-0.5 leading-snug">{outputItem.description}</p>
                </div>
              </div>

              {/* Item stats / effects breakdown */}
              {outputItem.stats && (
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  {outputItem.stats.attack && (
                    <div className="p-2 rounded-lg bg-rose-950/40 border border-rose-900/50">
                      <span className="text-rose-400 font-bold block">+{outputItem.stats.attack}</span>
                      <span className="text-[10px] text-stone-400">Ataque</span>
                    </div>
                  )}
                  {outputItem.stats.defense && (
                    <div className="p-2 rounded-lg bg-blue-950/40 border border-blue-900/50">
                      <span className="text-blue-400 font-bold block">+{outputItem.stats.defense}</span>
                      <span className="text-[10px] text-stone-400">Defesa</span>
                    </div>
                  )}
                  {outputItem.stats.gatheringBonus && (
                    <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-900/50">
                      <span className="text-amber-400 font-bold block">+{outputItem.stats.gatheringBonus}%</span>
                      <span className="text-[10px] text-stone-400">Bônus Coleta</span>
                    </div>
                  )}
                </div>
              )}

              {/* Ingredients Checklist */}
              <div>
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
                  Materiais Necessários (x{craftQuantity})
                </h4>
                <div className="space-y-2">
                  {selectedRecipe.ingredients.map((ing) => {
                    const ingItem = ITEMS_DATABASE[ing.itemId];
                    const have = getIngredientCount(ing.itemId);
                    const needed = ing.quantity * craftQuantity;
                    const isEnough = have >= needed;

                    return (
                      <div
                        key={ing.itemId}
                        className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                          isEnough
                            ? 'bg-stone-950/80 border-stone-800'
                            : 'bg-rose-950/20 border-rose-900/40 text-rose-300'
                        }`}
                      >
                        <span className="font-medium text-stone-300">{ingItem?.name || ing.itemId}</span>
                        <span
                          className={`font-mono font-bold ${
                            isEnough ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {have} / {needed}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Selector */}
              <div className="p-3 rounded-xl bg-stone-950/60 border border-stone-800 flex items-center justify-between">
                <span className="text-xs text-stone-400 font-medium">Quantidade a criar:</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCraftQuantity((q) => Math.max(1, q - 1))}
                    className="w-7 h-7 rounded bg-stone-800 text-stone-200 font-bold text-sm hover:bg-stone-700"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-mono font-bold text-amber-400 text-sm">
                    {craftQuantity}
                  </span>
                  <button
                    onClick={() => setCraftQuantity((q) => q + 1)}
                    className="w-7 h-7 rounded bg-stone-800 text-stone-200 font-bold text-sm hover:bg-stone-700"
                  >
                    +
                  </button>
                  <button
                    onClick={() => setCraftQuantity(getMaxCraftable(selectedRecipe))}
                    className="px-2 py-1 rounded bg-stone-800 text-[10px] font-bold text-amber-300 hover:bg-stone-700"
                  >
                    Max
                  </button>
                </div>
              </div>
            </div>

            {/* Action Craft Button */}
            <div className="mt-4 pt-3 border-t border-stone-800">
              <button
                disabled={!canCraftRecipe(selectedRecipe, craftQuantity)}
                onClick={() => craftItem(selectedRecipe, craftQuantity)}
                className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition transform active:scale-[0.98] cursor-pointer ${
                  canCraftRecipe(selectedRecipe, craftQuantity)
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-stone-950 hover:from-amber-400 hover:to-amber-500'
                    : 'bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700'
                }`}
              >
                <Flame className="w-4 h-4 text-amber-950" />
                Criar {craftQuantity > 1 ? `(${craftQuantity}x)` : ''} (+{selectedRecipe.xpReward * craftQuantity} XP em {selectedRecipe.skill.toUpperCase()})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
