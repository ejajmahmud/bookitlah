export interface DynamicPriceInput {
  basePriceMyr: number;
  hourOfDay: number; // 0-23
  occupancyRate: number; // 0.0 - 1.0
  peakUpliftPct?: number; // default 15
  offPeakDiscountPct?: number; // default 15
}

export function calculateDynamicPrice({
  basePriceMyr,
  hourOfDay,
  occupancyRate,
  peakUpliftPct = 15,
  offPeakDiscountPct = 15,
}: DynamicPriceInput): { finalPriceMyr: number; adjustmentPct: number } {
  const isPeakHour = hourOfDay >= 18 && hourOfDay <= 22;
  let adjustmentPct = 0;

  if (isPeakHour || occupancyRate >= 0.75) {
    adjustmentPct = peakUpliftPct;
  } else if (occupancyRate <= 0.3) {
    adjustmentPct = -offPeakDiscountPct;
  }

  const finalPriceMyr = Math.round(basePriceMyr * (1 + adjustmentPct / 100) * 100) / 100;
  return { finalPriceMyr, adjustmentPct };
}
