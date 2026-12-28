// Plain role data, safe to import in client components.

export type Role = "owner" | "admin" | "finance" | "staff" | "viewer" | "partner";
export type Job = "encoder" | "creative";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  finance: "Finance",
  staff: "Staff",
  viewer: "Viewer",
  partner: "Partner",
};

export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including team and billing",
  admin: "Everything except team and billing",
  finance: "Profit, costs, remittances, expenses and reports. Cannot manage the team or settings",
  staff: "Orders, stock, chats or content. Cannot see profit or costs",
  viewer: "Can read reports. Cannot change anything",
  partner: "Co-owner. Reads every number, changes nothing",
};

export const JOB_LABEL: Record<Job, string> = { encoder: "Encoder and responder", creative: "Creative" };
export const JOB_HELP: Record<Job, string> = {
  encoder: "Answers chats, encodes and ships orders",
  creative: "Makes videos, photos and posts",
};

/** Roles that may see profit, costs and ad spend. */
export const SEES_MONEY: Role[] = ["owner", "admin", "finance", "viewer", "partner"];

/** Which AI feed and team chat items a role sees. The database hides the rest too; the app asks so "View as" matches. */
export const audiencesFor = (role: Role) => (SEES_MONEY.includes(role) ? ["team", "money"] : ["team"]);

/** Roles that may upload files and change orders (viewers and partners only read). */
export const CAN_WRITE: Role[] = ["owner", "admin", "finance", "staff"];

/** Roles that run the business: team, settings, AI rules. */
export const MANAGES: Role[] = ["owner", "admin"];

/** Roles that may set product costs and add ad spend. */
export const SETS_COSTS: Role[] = ["owner", "admin", "finance"];
