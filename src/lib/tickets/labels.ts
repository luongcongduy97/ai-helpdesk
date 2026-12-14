import type { Category, Priority, Status } from "@/db/schema";

export const CATEGORY_LABELS: Record<Category, string> = {
  billing: "Billing",
  bug: "Bug",
  feature_request: "Feature request",
  account: "Account",
  other: "Other",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  drafted: "Draft ready",
  answered: "Answered",
  closed: "Closed",
};
