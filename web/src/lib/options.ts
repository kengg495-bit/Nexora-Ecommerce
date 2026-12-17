// Choices used in the sign-up and settings forms. Values match what the database stores.

export const CHANNELS = [
  { value: "shopee", label: "Shopee" },
  { value: "tiktok_shop", label: "TikTok Shop" },
  { value: "lazada", label: "Lazada" },
  { value: "facebook", label: "Facebook / Messenger" },
  { value: "instagram", label: "Instagram" },
  { value: "website", label: "Own website" },
  { value: "other", label: "Other" },
] as const;

export const CATEGORIES = [
  "Beauty and skincare",
  "Fashion and apparel",
  "Food and drinks",
  "Health and supplements",
  "Home and living",
  "Gadgets and electronics",
  "Baby and kids",
  "Other",
] as const;

export const ORDER_BANDS = [
  { value: "under_300", label: "Under 300 orders a month" },
  { value: "300_1500", label: "300 to 1,500 a month" },
  { value: "1500_5000", label: "1,500 to 5,000 a month" },
  { value: "over_5000", label: "Over 5,000 a month" },
] as const;

export const BUSINESS_TYPES = [
  { value: "ecommerce", label: "Online selling", help: "Shopee, TikTok, Lazada, Facebook, COD", ready: true },
  { value: "logistics", label: "Logistics / courier", help: "Riders, hubs, deliveries", ready: false },
  { value: "clinic", label: "Clinic", help: "Patients, bookings, services", ready: false },
  { value: "real_estate", label: "Real estate", help: "Listings, leads, agents", ready: false },
] as const;

export const WAITLIST_NEEDS = [
  "Know my real profit",
  "Track staff and cash",
  "Answer customer chats",
  "Bookings and schedules",
  "Reports for partners",
] as const;

const channelValues: string[] = CHANNELS.map((c) => c.value);
const bandValues: string[] = ORDER_BANDS.map((b) => b.value);
const categoryValues: string[] = [...CATEGORIES];

export const pickChannels = (vals: FormDataEntryValue[]) =>
  vals.filter((v): v is string => typeof v === "string" && channelValues.includes(v));
export const pickBand = (v: FormDataEntryValue | null) => (typeof v === "string" && bandValues.includes(v) ? v : null);
export const pickCategory = (v: FormDataEntryValue | null) =>
  typeof v === "string" && categoryValues.includes(v) ? v : null;
export const channelLabel = (v: string) => CHANNELS.find((c) => c.value === v)?.label ?? v;
export const bandLabel = (v: string | null) => ORDER_BANDS.find((b) => b.value === v)?.label ?? "Not set";
