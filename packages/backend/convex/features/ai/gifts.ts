import { CREDITS_PRICING } from "../credits/pricing";

export type VirtualGiftIcon =
  | "coffee"
  | "flower"
  | "disc"
  | "shirt"
  | "gem"
  | "plane";

export interface VirtualGift {
  id: string;
  name: string;
  credits: number;
  bondXp: number;
  tagline: string;
  icon: VirtualGiftIcon;
  includesVoiceNote: boolean;
}

export const VIRTUAL_GIFTS: ReadonlyArray<VirtualGift> = [
  {
    id: "matcha-latte",
    name: "Matcha Latte",
    credits: 3,
    bondXp: 3,
    tagline: "Warm & cozy pick-me-up",
    icon: "coffee",
    includesVoiceNote: false,
  },
  {
    id: "velvet-rose",
    name: "Velvet Rose",
    credits: 5,
    bondXp: 6,
    tagline: "Classic romantic gesture",
    icon: "flower",
    includesVoiceNote: false,
  },
  {
    id: "vinyl-record",
    name: "Vintage Vinyl",
    credits: 10,
    bondXp: 12,
    tagline: "Thoughtful soundtrack gift",
    icon: "disc",
    includesVoiceNote: false,
  },
  {
    id: "cozy-hoodie",
    name: "Cozy Hoodie",
    credits: 15,
    bondXp: 18,
    tagline: "Feels like a warm hug",
    icon: "shirt",
    includesVoiceNote: false,
  },
  {
    id: "starlight-necklace",
    name: "Starlight Necklace",
    credits: 25,
    bondXp: 30,
    tagline: "Unlocks a spoken voice thank-you",
    icon: "gem",
    includesVoiceNote: true,
  },
  {
    id: "weekend-getaway",
    name: "Weekend Getaway",
    credits: 50,
    bondXp: 65,
    tagline: "Huge bond surge + voice thank-you",
    icon: "plane",
    includesVoiceNote: true,
  },
];

export function getVirtualGiftById(giftId: string): VirtualGift | undefined {
  return VIRTUAL_GIFTS.find((gift) => gift.id === giftId);
}

export function getEffectiveGiftPrice(
  gift: VirtualGift,
  isPremium: boolean,
): number {
  if (!isPremium) {
    return gift.credits;
  }

  const discountFactor =
    (100 - CREDITS_PRICING.PRO_GIFT_DISCOUNT_PERCENT) / 100;
  return Math.max(1, Math.floor(gift.credits * discountFactor));
}
