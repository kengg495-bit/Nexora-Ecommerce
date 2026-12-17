// Plain role data, safe to import in client components.

export type Role = "owner" | "admin" | "staff" | "viewer" | "partner";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  staff: "Staff",
  viewer: "Viewer",
  partner: "Partner",
};

export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including team and billing",
  admin: "Everything except team and billing",
  staff: "Orders, stock and chats. Cannot see profit or costs",
  viewer: "Can read reports. Cannot change anything",
  partner: "Co-owner. Reads every number, changes nothing",
};

/** Roles that may see profit, costs and ad spend. */
export const SEES_MONEY: Role[] = ["owner", "admin", "viewer", "partner"];

/** Roles that may upload files and change orders (viewers and partners only read). */
export const CAN_WRITE: Role[] = ["owner", "admin", "staff"];
