/**
 * POS systems venues have asked to connect. None is connected yet: a connection is only listed as available
 * once its connector has been built and tested against that POS.
 */
export const POS_PROVIDERS = [
  { key: "zeoniq", name: "Zeoniq POS", note: "We are asking Zeoniq what its Open API allows for booking systems." },
  { key: "loyverse", name: "Loyverse", note: "Its API is public. The connection has not been built yet." },
  { key: "storehub", name: "StoreHub", note: "Access is arranged through StoreHub for each store." },
  { key: "qashier", name: "Qashier", note: "Access is arranged through Qashier's Malaysia team." },
  { key: "odoo", name: "Odoo", note: "Its API is on Odoo's custom plans only." },
  { key: "other", name: "Another POS", note: "Tell us which one you use." },
] as const;

export type PosProviderKey = (typeof POS_PROVIDERS)[number]["key"];

export function posProvider(key: string) {
  return POS_PROVIDERS.find((p) => p.key === key) ?? null;
}
