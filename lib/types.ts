// The Partner API's answers, as this app reads them. The full schemas are in
// the API reference (https://api.ripcars.com/v1/openapi.json); these name only
// what the pages use, plus a few fields worth knowing exist.

export const TIERS = ["Common", "Uncommon", "Rare", "Epic", "Legendary"] as const;
export type Tier = (typeof TIERS)[number];

/** GET /v1/machines → machines[] */
export interface Machine {
  code: string;
  name: string;
  blurb: string;
  /** The headline price. */
  priceUsdc: number;
  /** What is actually charged: 1/100 of the price on the sandbox. */
  chargeUsdc: number;
  wasPriceUsdc?: number;
  /** Fractions: { Common: 0.75, … } */
  odds: Record<Tier, number>;
  /** Each tier's car value range, in dollars. */
  bands: Partial<Record<Tier, { min: number; max: number }>>;
  /** Share of a car's value its sell-back pays (0.9 = 90%). */
  buybackPct: number;
  stopped: { since: string; reason: string | null } | null;
  soldOut: boolean;
  paused: boolean;
  codesOnly: boolean;
  /** The most one purchase may hold right now (0 when sold out). */
  maxQuantity: number;
  pullsLeft: number | null;
  isNew: boolean;
}

export interface MachinesResponse {
  env: "prod" | "test";
  machines: Machine[];
  enabled: boolean;
  /** Turbo (Commons sold back at the rip) is offered. */
  turbo: boolean;
}

/** POST /v1/packs/buy */
export interface BuyResponse {
  paymentId: string;
  /** base64, already signed by Rip Cars as fee payer. */
  transaction: string;
  lastValidBlockHeight: number;
  machine: string;
  quantity: number;
  amountUsdc: number;
  turbo: boolean;
}

/** One car of a bundle: `id` is its mint. */
export interface BundleCar {
  id: string | null;
  name: string;
  image?: string | null;
  series?: string | null;
  fmv: number | null;
}

/**
 * A pack can hold a BUNDLE: two to four cars, delivered together and shown as
 * one item. `split` says it is one. Its `id` is then the pull's id, NOT a mint,
 * its `image` is null, and its cars are in `contents`, each its own NFT.
 */
export interface MaybeBundle {
  split?: true;
  contents?: BundleCar[];
}

/** The NFTs an item is, which is what POST /v1/buyback takes: a bundle's cars, or the car itself. */
export function mintsOf(item: { id: string | null } & MaybeBundle): string[] {
  return (item.split ? (item.contents ?? []).map((c) => c.id) : [item.id]).filter((id): id is string => id !== null);
}

/** The picture to show for an item: its own, or its bundle's first car's. */
export function imageOf(item: { image?: string | null } & MaybeBundle): string | null {
  return item.image ?? item.contents?.find((c) => c.image)?.image ?? null;
}

/** A car as the open and the purchase describe it. `id` is its mint (the NFT), unless it is a bundle. */
export interface DrawCar extends MaybeBundle {
  id: string | null;
  name: string;
  /** The pack tier it rolled. */
  rarity: string;
  price: number;
  image?: string | null;
  /** What it is worth now, and what selling it back would pay. */
  fmv: number | null;
  buyback: number | null;
  collectorRarity: string | null;
  series: string | null;
  soldBack?: boolean;
  /** A Common Turbo sold at the rip: never delivered, paid in USDC instead. */
  turbo?: { offer: number; payout: "owed" | "sending" | "paid" | "held"; signature: string | null };
  /** A Common Turbo was asked to sell that was delivered instead, and why. */
  turboSkipped?: string;
}

/** POST /v1/packs/open */
export interface DrawResult {
  /** The draw's id: what /v1/verify/{drawId} checks. */
  memo: string;
  rarity: string;
  roll: number;
  car: DrawCar;
  machine: string | null;
  awardSignature: string | null;
}

export type SlotStatus = "done" | "opening" | "queued" | "unopened" | "needs_review" | "refunded";

/** GET /v1/purchases/{paymentId} */
export interface Purchase {
  txSignature: string;
  machine: string | null;
  slots: number;
  done: number;
  turbo: boolean;
  items: { slot: number; memo: string; status: SlotStatus; car: DrawCar | null; lastError?: string | null }[];
}

/** GET /v1/purchases?wallet= */
export interface PendingResponse {
  purchases: { txSignature: string; machine: string; slots: number; ripped: boolean; opened: number; paidAt: string }[];
  asOf: string | null;
}

/** GET /v1/wallets/{wallet}/cars → [] */
export interface MyCar extends MaybeBundle {
  /** The mint, unless it is a bundle: sell with `mintsOf`. */
  id: string;
  name: string;
  rarity: string;
  price: number;
  fmv: number | null;
  /** Indicative sell-back offer now; null when this car cannot be sold back. */
  buyback: number | null;
  image?: string | null;
  mintedAt: string;
}

/** POST /v1/buyback */
export interface SellResponse {
  /** The swap's id: confirm with it. */
  signature: string;
  transaction: string;
  /** What the wallet receives, in USDC. */
  offer: number;
  items: { mint: string; offer: number }[];
}

/** POST /v1/buyback/confirm */
export interface ConfirmResponse {
  signature: string;
  settled: boolean;
  items: { mint: string; status: "settled" | "pending" | "no-buyback" | "not-ours"; offer: number | null }[];
}

/** GET /v1/verify/{drawId} (the proof's own fields are left out here) */
export interface VerifyResponse {
  memo: string;
  valid: boolean;
  rarityMatches: boolean;
  commitPending: boolean;
  reasons: string[];
  verifyUrl: string;
}

export interface SoldBack {
  drawId: string;
  mint: string | null;
  offerUsdc: number | null;
  source: string;
  settledAt: string;
}

export interface PulledCar {
  mint: string | null;
  name: string | null;
  image: string | null;
  valueUsdc: number | null;
}

/** GET /v1/pulls → pulls[]; also a `pack.opened` event's data (without soldBack). */
export interface Pull {
  drawId: string;
  paymentId: string | null;
  slot: number;
  /** The buyer. Public on chain; this app does not show it. */
  wallet: string | null;
  machine: string | null;
  rarity: string | null;
  roll: number | null;
  car: PulledCar;
  /** The cars of a pack that held a bundle (`car.mint` is then null), each sold back on its own. */
  bundle: { count: number; cars: (PulledCar & { soldBack?: SoldBack | null })[] } | null;
  turbo: { offerUsdc: number | null } | null;
  openedAt: string;
  verifyUrl: string;
  soldBack?: SoldBack | null;
}

/** One event, as the webhook, the stream and GET /v1/events all carry it. */
export interface PartnerEvent<T = Record<string, unknown>> {
  /** `pack.opened:<drawId>`, `buyback.settled:<drawId>` (`….<n>` for a bundle's car): stable, dedupe on it. */
  id: string;
  type: "pack.opened" | "buyback.settled" | "webhook.test";
  createdAt: string;
  data: T;
}
