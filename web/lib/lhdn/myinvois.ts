export interface EInvoicePayload {
  tenantTin: string;
  tenantBrn: string;
  orderId: string;
  totalMyr: number;
  taxMyr: number;
  issuedAtIso: string;
}

export function validateEInvoicePayload(payload: EInvoicePayload): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!payload.tenantTin.trim()) errors.push("Missing LHDN TIN");
  if (!payload.tenantBrn.trim()) errors.push("Missing BRN");
  if (payload.totalMyr <= 0) errors.push("Total must be greater than 0");
  return { valid: errors.length === 0, errors };
}
