"use client";

import {
  Car,
  Coffee,
  Gift,
  Heart,
  HelpCircle,
  Home,
  Layers,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  Utensils,
} from "lucide-react";

export const CATEGORY_ICON_OPTIONS = [
  { key: "shopping-basket", label: "Grocery" },
  { key: "utensils", label: "Food" },
  { key: "shopping-bag", label: "Personal" },
  { key: "layers", label: "Others" },
  { key: "coffee", label: "Coffee" },
  { key: "car", label: "Transport" },
  { key: "home", label: "Home" },
  { key: "receipt", label: "Bills" },
  { key: "heart", label: "Health" },
  { key: "gift", label: "Gifts" },
  { key: "tag", label: "General" },
] as const;

export const CATEGORY_COLOR_SWATCHES = [
  "#15803D",
  "#C2410C",
  "#1D4ED8",
  "#57534E",
  "#0D5C48",
  "#0F766E",
  "#B45309",
  "#BE123C",
  "#4338CA",
  "#334155",
] as const;

export function CategoryIcon({
  icon,
  size = 16,
}: {
  icon?: string | null;
  size?: number;
}) {
  switch (icon) {
    case "shopping-basket":
      return <ShoppingBasket size={size} strokeWidth={2} />;
    case "utensils":
      return <Utensils size={size} strokeWidth={2} />;
    case "shopping-bag":
      return <ShoppingBag size={size} strokeWidth={2} />;
    case "layers":
      return <Layers size={size} strokeWidth={2} />;
    case "coffee":
      return <Coffee size={size} strokeWidth={2} />;
    case "car":
      return <Car size={size} strokeWidth={2} />;
    case "home":
      return <Home size={size} strokeWidth={2} />;
    case "receipt":
      return <Receipt size={size} strokeWidth={2} />;
    case "heart":
      return <Heart size={size} strokeWidth={2} />;
    case "gift":
      return <Gift size={size} strokeWidth={2} />;
    case "help-circle":
      return <HelpCircle size={size} strokeWidth={2} />;
    default:
      return <Tag size={size} strokeWidth={2} />;
  }
}
