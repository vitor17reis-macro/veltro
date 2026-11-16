import {
  Utensils, Car, Home, ShoppingBag, HeartPulse, GraduationCap,
  Plane, Wifi, Smartphone, Gift, Coffee, Fuel, Bus, Dumbbell,
  Music, Film, Gamepad2, Book, Briefcase, Baby, PawPrint, Scissors,
  Shirt, Plug, Wrench, Stethoscope, Pill, Banknote, Receipt, Wallet,
  Landmark, Droplet, Zap, Train, Bike, Umbrella, CreditCard, Percent,
  Building, Trees, ParkingCircle, Pizza, ShoppingCart, Tv, Globe, Star, Tag, TrendingUp,
  type LucideIcon,
} from "lucide-react"

const ICON_MAP: Record<string, LucideIcon> = {
  "utensils": Utensils, "car": Car, "home": Home, "shopping-bag": ShoppingBag,
  "heart-pulse": HeartPulse, "graduation-cap": GraduationCap, "plane": Plane,
  "wifi": Wifi, "smartphone": Smartphone, "gift": Gift, "coffee": Coffee,
  "fuel": Fuel, "bus": Bus, "dumbbell": Dumbbell, "music": Music, "film": Film,
  "gamepad": Gamepad2, "book": Book, "briefcase": Briefcase, "baby": Baby,
  "paw": PawPrint, "scissors": Scissors, "shirt": Shirt, "plug": Plug,
  "wrench": Wrench, "stethoscope": Stethoscope, "pill": Pill, "banknote": Banknote,
  "receipt": Receipt, "wallet": Wallet, "landmark": Landmark, "droplet": Droplet,
  "zap": Zap, "train": Train, "bike": Bike, "umbrella": Umbrella,
  "credit-card": CreditCard, "percent": Percent, "building": Building,
  "trees": Trees, "parking": ParkingCircle, "pizza": Pizza, "cart": ShoppingCart,
  "tv": Tv, "globe": Globe, "star": Star, "trending-up": TrendingUp, "tag": Tag,
}

export function getCategoryIcon(iconId: string) {
  return ICON_MAP[iconId] || Tag
}
