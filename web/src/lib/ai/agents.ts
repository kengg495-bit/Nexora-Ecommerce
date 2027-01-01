// The AI team, as shown in the mockup. Plain data, safe in client components.
// "modes" lists what the owner may choose on the "AI permissions" page:
//   ask  = the AI prepares, a person confirms (default)
//   auto = the AI does it and tells you, with Undo
//   off  = the helper is switched off
import type { Role } from "@/lib/roles";

/** An AI call that was not allowed: the helper is off, or the allowance is used up. */
export class AgentBlocked extends Error {}

export type AgentMode = "ask" | "auto" | "off";
export type Agent = {
  key: string;
  name: string;
  job: string;
  color: string;
  icon: string; // NavIcon name
  forWho: string;
  modes: AgentMode[];
  // ai     = works today and is switched with the modes above; uses an AI model (counts toward the plan's AI tasks) unless noModel is set
  // rules  = works today with plain rules and math, no AI cost; it has its own page and its own on/off
  // coming = not built yet
  status: "ai" | "rules" | "coming";
  where?: { label: string; path: string }; // for "rules" helpers: where it lives and is switched, relative to the business
  askLabel?: string;
  noModel?: true; // switched with the modes above, but works with plain rules: no AI model, no AI cost
};

/** Works with plain rules and math, so it never costs an AI task. */
export const usesRules = (a: Agent) => a.status === "rules" || a.noModel === true;

/** Works today, in either way. */
export const isWorking = (a: Agent) => a.status !== "coming";

export const AGENTS: Agent[] = [
  { key: "order_encoder", name: "Order Encoder", job: "Turns a chat or screenshot into an order", color: "#433cdf", icon: "encode",
    forWho: "Encoders", modes: ["ask", "off"], status: "ai", askLabel: "Fills the form; a person saves" },
  { key: "cod_risk", name: "COD Risk Check", job: "Flags buyers likely to refuse a COD parcel", color: "#945307", icon: "orders",
    forWho: "Encoders, Admin", modes: ["ask", "auto", "off"], status: "ai", noModel: true, askLabel: "Flags it; a person confirms with the buyer" },
  { key: "move_in", name: "Move-in Assistant", job: "Matches the columns of any spreadsheet you upload", color: "#2365a7", icon: "upload",
    forWho: "Everyone who uploads", modes: ["ask", "off"], status: "ai", noModel: true, askLabel: "Suggests; a person confirms" },
  { key: "daily_brief", name: "Daily Brief", job: "Yesterday's sales, profit and problems at 8 AM", color: "#087532", icon: "home",
    forWho: "Owner, Finance", modes: ["auto", "off"], status: "rules", where: { label: "On or off in Settings", path: "/settings" } },
  { key: "ask_verity", name: "Verity AI", job: "Leads the team chat: answers questions about your business and passes jobs to the right helper", color: "#433cdf", icon: "ai",
    forWho: "Everyone, by role", modes: ["auto", "off"], status: "ai", askLabel: "Answers in the team chat; never changes data" },
  { key: "fee_watcher", name: "Fee Watcher", job: "Spots fee changes and products that stopped making money", color: "#b72543", icon: "costs",
    forWho: "Owner, Finance", modes: ["ask", "off"], status: "rules", where: { label: "Open Profit Guard", path: "/profit-guard" } },
  { key: "money_recovery", name: "Money Recovery", job: "Finds missing remittances and drafts the claim", color: "#087532", icon: "costs",
    forWho: "Finance", modes: ["ask", "off"], status: "rules", where: { label: "Open Money recovery", path: "/recovery" } },
  { key: "chat_responder", name: "Chat Responder", job: "Drafts Taglish replies to buyers in Messenger and Instagram from your own prices", color: "#433cdf", icon: "inbox",
    forWho: "Responders", modes: ["ask", "off"], status: "ai", askLabel: "Drafts the reply; a person sends" },
  { key: "content_helper", name: "Content Helper", job: "Captions, clips and product photos for creatives", color: "#7c3aed", icon: "products",
    forWho: "Creatives", modes: ["ask", "off"], status: "coming" },
  { key: "ads_analyst", name: "Ads Analyst", job: "Finds ads that lose money after RTS and fees", color: "#b72543", icon: "ads",
    forWho: "Owner", modes: ["ask", "off"], status: "rules", where: { label: "Open Ads Analyst", path: "/ads" } },
  { key: "restock", name: "Restock Forecast", job: "Says when stock runs out and how many to order", color: "#2365a7", icon: "restock",
    forWho: "Admin", modes: ["ask", "off"], status: "rules", where: { label: "Open Restock Forecast", path: "/restock" } },
  { key: "trend_radar", name: "Trend Radar", job: "What to sell next, with profit and saturation", color: "#945307", icon: "activity",
    forWho: "Owner, Creatives", modes: ["auto", "off"], status: "coming" },
];

export const agentByKey = (key: string) => AGENTS.find((a) => a.key === key);

export const MODE_LABEL: Record<AgentMode, string> = {
  ask: "Ask me first",
  auto: "Do it and tell me",
  off: "Off",
};

/** Topics the AI always hands to a person. */
export const HANDOFF_TOPICS = [
  { key: "refunds", label: "Refunds and returns" },
  { key: "complaints", label: "Complaints and angry buyers" },
  { key: "legal", label: "Legal, DTI or police matters" },
  { key: "threats", label: "Threats or harassment" },
  { key: "discounts", label: "Discounts above the shop's usual" },
  { key: "bulk", label: "Bulk or reseller orders" },
] as const;

/** AI calls included per month, by plan. The trial gets enough to try every live helper. */
export const AI_MONTHLY_RUNS: Record<string, number> = { trial: 300, starter: 500, growth: 2000, pro: 8000, enterprise: 20000 };
export const aiMonthlyRuns = (plan: string) => AI_MONTHLY_RUNS[plan] ?? AI_MONTHLY_RUNS.trial;

/** Who may decide an AI item. */
export const decides = (role: Role, audience: "team" | "money") =>
  role === "owner" || role === "admin" || (audience === "money" && role === "finance");
