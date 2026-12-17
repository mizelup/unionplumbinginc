import { AppError } from './AppError';

export const TAX_PERMILLE = 28; // 2.8 %

export interface PriceTier {
  min_price: string;
  max_price: string | null;
  increment: string | null;
  requires_review: boolean;
}

export const toCents = (value: string | number) => Math.round(Number(value) * 100);
export const fromCents = (cents: number) => (cents / 100).toFixed(2);

export interface Pricing {
  purchaseCents: number;
  taxCents: number;
  costWithTaxCents: number;
  incrementCents: number | null;
  saleCents: number | null;
  status: 'auto' | 'pending_review';
}

// Todo en centavos enteros para evitar errores de punto flotante.
export function calculatePricing(purchasePrice: number | string, tiers: PriceTier[]): Pricing {
  const purchaseCents = toCents(purchasePrice);
  const taxCents = Math.round((purchaseCents * TAX_PERMILLE) / 1000);
  const costWithTaxCents = purchaseCents + taxCents;

  // Se busca el rango según el costo con taxes (min exclusivo, max inclusivo)
  const tier = tiers.find(
    (t) =>
      costWithTaxCents > toCents(t.min_price) &&
      (t.max_price === null || costWithTaxCents <= toCents(t.max_price)),
  );
  if (!tier) throw new AppError('No hay un rango de precios configurado para este valor', 500);

  if (tier.requires_review || tier.increment === null) {
    return { purchaseCents, taxCents, costWithTaxCents, incrementCents: null, saleCents: null, status: 'pending_review' };
  }

  const incrementCents = toCents(tier.increment);
  return {
    purchaseCents,
    taxCents,
    costWithTaxCents,
    incrementCents,
    saleCents: costWithTaxCents + incrementCents,
    status: 'auto',
  };
}