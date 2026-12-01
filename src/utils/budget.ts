import type { BrandId, MobileBrand, PhoneCategory, PhoneModel } from '../types/store.ts';
import { formatMoney } from './pricing.ts';

export type BudgetPriority = 'balanced' | 'savings' | 'camera' | 'flagship' | 'newest';
export type BudgetSortKey = 'recommended' | 'price-asc' | 'price-desc' | 'savings';

export interface BudgetQueryOptions {
  budget: number;
  stretchAmount?: number; // Default +₹20,000 above budget for stretch upgrades
  category?: PhoneCategory | 'all';
  brandId?: BrandId | 'all';
  priority?: BudgetPriority;
  sortBy?: BudgetSortKey;
  maxWithin?: number;
  maxAbove?: number;
}

export interface BudgetRecommendationItem {
  brand: MobileBrand;
  model: PhoneModel;
  savingsAmount: number;
  savingsPercent: number;
  /** Positive when under budget, negative when above budget */
  budgetDelta: number;
  overBy: number;
  underBy: number;
  highlightNote: string;
}

export interface BudgetRecommendationResult {
  budget: number;
  stretchCeiling: number;
  withinBudget: BudgetRecommendationItem[];
  aboveBudget: BudgetRecommendationItem[];
  stats: {
    totalMatchingWithin: number;
    totalMatchingAbove: number;
    avgFirstHandValueUnlocked: number;
    maxSavingsInsideBudget: number;
  };
}

function scoreModelForPriority(
  item: BudgetRecommendationItem,
  budget: number,
  priority: BudgetPriority
): number {
  const { model, savingsPercent, savingsAmount } = item;
  // Favor devices close to the customer's budget ceiling (maximize tier quality for their money)
  const budgetUtilization = budget > 0 ? Math.min(1, model.secondHandPrice / budget) : 0.5;
  const yearBonus = (model.releaseYear - 2020) * 8;

  switch (priority) {
    case 'savings':
      return savingsPercent * 2.2 + savingsAmount * 0.08 + budgetUtilization * 15;
    case 'camera':
      return (
        (model.category === 'Camera Pro' ? 45 : model.category === 'Flagship' ? 20 : 0) +
        savingsPercent +
        budgetUtilization * 35 +
        yearBonus
      );
    case 'flagship':
      return (
        (model.category === 'Flagship' ? 40 : model.category === 'Foldable' ? 30 : 10) +
        model.firstHandPrice * 0.05 +
        budgetUtilization * 35 +
        yearBonus
      );
    case 'newest':
      return model.releaseYear * 35 + budgetUtilization * 25 + savingsPercent * 0.6;
    case 'balanced':
    default:
      return budgetUtilization * 42 + savingsPercent * 1.15 + yearBonus + model.firstHandPrice * 0.025;
  }
}

function buildWithinNote(item: BudgetRecommendationItem): string {
  if (item.underBy === 0) return `Exact fit · Saves ${formatMoney(item.savingsAmount)}`;
  if (item.underBy <= 3000) return `Top pick · ${formatMoney(item.underBy)} to spare`;
  return `${formatMoney(item.underBy)} under · ${item.savingsPercent}% off`;
}

function buildAboveNote(item: BudgetRecommendationItem): string {
  const tierLabel =
    item.model.category === 'Camera Pro'
      ? 'Pro optics'
      : item.model.category === 'Foldable'
      ? 'Foldable'
      : item.model.category === 'Gaming'
      ? 'Gaming tier'
      : 'Flagship step-up';
  return `+${formatMoney(item.overBy)} stretch · ${tierLabel}`;
}

/**
 * Recommends certified second-hand mobiles both strictly WITHIN the customer's budget
 * and curated ABOVE-BUDGET stretch upgrades so shoppers can weigh stepping up a tier.
 */
export function recommendByBudget(
  brands: MobileBrand[],
  options: BudgetQueryOptions
): BudgetRecommendationResult {
  const budget = Math.max(5000, Math.round(options.budget));
  const stretchAmount = options.stretchAmount ?? 20000;
  const stretchCeiling = budget + stretchAmount;
  const category = options.category ?? 'all';
  const brandId = options.brandId ?? 'all';
  const priority = options.priority ?? 'balanced';
  const sortBy = options.sortBy ?? 'recommended';
  const maxWithin = options.maxWithin ?? 6;
  const maxAbove = options.maxAbove ?? 3;

  const withinPool: BudgetRecommendationItem[] = [];
  const abovePool: BudgetRecommendationItem[] = [];
  const allAboveFallback: BudgetRecommendationItem[] = [];

  for (const brand of brands) {
    if (brandId !== 'all' && brand.id !== brandId) continue;

    for (const model of brand.models) {
      if (category !== 'all' && model.category !== category) continue;

      const savingsAmount = Math.max(0, model.firstHandPrice - model.secondHandPrice);
      const savingsPercent =
        model.firstHandPrice > 0 ? Math.round((savingsAmount / model.firstHandPrice) * 100) : 0;
      const budgetDelta = budget - model.secondHandPrice;

      const entry: BudgetRecommendationItem = {
        brand,
        model,
        savingsAmount,
        savingsPercent,
        budgetDelta,
        overBy: Math.max(0, model.secondHandPrice - budget),
        underBy: Math.max(0, budget - model.secondHandPrice),
        highlightNote: '',
      };

      if (model.secondHandPrice <= budget) {
        entry.highlightNote = buildWithinNote(entry);
        withinPool.push(entry);
      } else {
        entry.highlightNote = buildAboveNote(entry);
        allAboveFallback.push(entry);
        if (model.secondHandPrice <= stretchCeiling) {
          abovePool.push(entry);
        }
      }
    }
  }

  withinPool.sort((a, b) => {
    if (sortBy === 'price-asc') return a.model.secondHandPrice - b.model.secondHandPrice;
    if (sortBy === 'price-desc') return b.model.secondHandPrice - a.model.secondHandPrice;
    if (sortBy === 'savings') return b.savingsPercent - a.savingsPercent || b.savingsAmount - a.savingsAmount;
    return scoreModelForPriority(b, budget, priority) - scoreModelForPriority(a, budget, priority);
  });

  // For above-budget upgrades, prefer closest step-up with highest savings/value
  const effectiveAbove = abovePool.length > 0 ? abovePool : allAboveFallback;
  effectiveAbove.sort((a, b) => {
    if (sortBy === 'price-asc') return a.model.secondHandPrice - b.model.secondHandPrice;
    if (sortBy === 'price-desc') return b.model.secondHandPrice - a.model.secondHandPrice;
    if (sortBy === 'savings') return b.savingsPercent - a.savingsPercent || b.savingsAmount - a.savingsAmount;
    const scoreA = a.savingsPercent * 1.4 + a.model.firstHandPrice * 0.0004 - a.overBy * 0.0035;
    const scoreB = b.savingsPercent * 1.4 + b.model.firstHandPrice * 0.0004 - b.overBy * 0.0035;
    return scoreB - scoreA;
  });

  const avgFirstHandValueUnlocked =
    withinPool.length > 0
      ? Math.round(
          withinPool.reduce((sum, i) => sum + i.model.firstHandPrice, 0) / withinPool.length
        )
      : 0;

  const maxSavingsInsideBudget =
    withinPool.length > 0 ? Math.max(...withinPool.map((i) => i.savingsAmount)) : 0;

  return {
    budget,
    stretchCeiling,
    withinBudget: withinPool.slice(0, maxWithin),
    aboveBudget: effectiveAbove.slice(0, maxAbove),
    stats: {
      totalMatchingWithin: withinPool.length,
      totalMatchingAbove: effectiveAbove.length,
      avgFirstHandValueUnlocked,
      maxSavingsInsideBudget,
    },
  };
}
