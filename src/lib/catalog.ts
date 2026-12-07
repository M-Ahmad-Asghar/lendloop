import type { Category, Condition } from "../../convex/lib/validators";
export { CATEGORIES, CONDITIONS, LIMITS } from "../../convex/lib/validators";
export type { Category, Condition };

export const CATEGORY_LABEL: Record<Category, string> = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
};

export const CONDITION_LABEL: Record<Condition, string> = {
  new: "New",
  good: "Good",
  fair: "Fair",
  worn: "Worn",
};
