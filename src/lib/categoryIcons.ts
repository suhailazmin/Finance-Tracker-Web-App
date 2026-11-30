import {
  ArrowLeftRight,
  Banknote,
  BriefcaseBusiness,
  Car,
  ChartNoAxesCombined,
  Clapperboard,
  CreditCard,
  Ellipsis,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  PiggyBank,
  Plane,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Store,
  Tag,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react'

// Picks an icon from a category's name; anything unrecognised gets a tag.
// Order matters: the first match wins, so specific words come before general ones
// ("Debt & Loan Payments" is a card, not a salary "pay").
const rules: [RegExp, LucideIcon][] = [
  [/^others?\b|miscellan/i, Ellipsis],
  [/debt|loan|credit|instal/i, CreditCard],
  [/transfer|own account/i, ArrowLeftRight],
  [/insur|takaful/i, ShieldCheck],
  [/saving/i, PiggyBank],
  [/refund|reimburs|returned/i, RotateCcw],
  [/invest|dividend|interest|return/i, ChartNoAxesCombined],
  [/allowance|elaun|pocket/i, HandCoins],
  [/bonus|reward|cashback|incentive/i, Gift],
  [/gift|donat|charity|zakat/i, Gift],
  [/grocer|market|mart/i, ShoppingBasket],
  [/petrol|fuel|gas/i, Fuel],
  [/food|eat|dining|restaurant|makan|coffee|drink/i, Utensils],
  [/bill|utilit|phone|internet|electric|water/i, Receipt],
  // whole words for the short ones, so "Business" isn't a bus and "Cardiology" isn't a car
  [/transport|grab|taxi|\bcars?\b|parking|toll|\bbus\b|train/i, Car],
  [/shop|cloth|fashion/i, ShoppingBag],
  [/health|medic|doctor|clinic|pharma|hospital|dental/i, HeartPulse],
  [/rent|hous|home|mortgage/i, House],
  [/travel|trip|holiday|flight|hotel/i, Plane],
  [/entertain|movie|game|fun|stream|hobb/i, Clapperboard],
  [/educat|school|course|tuition|book/i, GraduationCap],
  [/family|personal|child|kid|parent|groom/i, Users],
  [/salary|wage|pay|gaji/i, Banknote],
  [/business|sales/i, Store],
  [/freelance|side|part.?time/i, BriefcaseBusiness],
]

export function iconForName(name: string | undefined): LucideIcon {
  if (!name) return Tag
  return rules.find(([re]) => re.test(name))?.[1] ?? Tag
}
