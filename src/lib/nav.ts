import {
  Landmark,
  LayoutDashboard,
  PiggyBank,
  ReceiptText,
  Repeat,
  Shapes,
  Target,
  Upload,
  UserRound,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react'

// One name per page, used in the sidebar, the phone tab bar and More menu, the search menu and
// the page title
export type NavLink = {
  to: string
  label: string
  hint: string
  icon: LucideIcon
}

export const navGroups: { title: string; links: NavLink[] }[] = [
  {
    title: 'Overview',
    links: [
      {
        to: '/',
        label: 'Dashboard',
        hint: 'Your month at a glance',
        icon: LayoutDashboard,
      },
      {
        to: '/transactions',
        label: 'Transactions',
        hint: 'Everything you earned and spent',
        icon: ReceiptText,
      },
      {
        to: '/budgets',
        label: 'Budgets',
        hint: 'Monthly spending limits',
        icon: Target,
      },
    ],
  },
  {
    title: 'Money',
    links: [
      {
        to: '/accounts',
        label: 'Accounts',
        hint: 'Balances and net worth',
        icon: Landmark,
      },
      {
        to: '/goals',
        label: 'Savings goals',
        hint: 'What you’re saving towards',
        icon: PiggyBank,
      },
      {
        to: '/recurring',
        label: 'Recurring',
        hint: 'Salary, rent and bills each month',
        icon: Repeat,
      },
    ],
  },
  {
    title: 'Setup',
    links: [
      {
        to: '/import',
        label: 'Import statement',
        hint: 'Add transactions from a bank CSV',
        icon: Upload,
      },
      {
        to: '/categories',
        label: 'Categories',
        hint: 'Groups for spending and income',
        icon: Shapes,
      },
      {
        to: '/rules',
        label: 'Auto-categorize',
        hint: 'Keywords that pick a category',
        icon: WandSparkles,
      },
    ],
  },
]

export const accountLink: NavLink = {
  to: '/account',
  label: 'Account',
  hint: 'Password, appearance and your data',
  icon: UserRound,
}

export const links = navGroups.flatMap((g) => g.links)

// phones: the first three are tabs, the rest (and Account) sit under "More"
export const tabLinks = links.slice(0, 3)
export const moreLinks = [...links.slice(3), accountLink]

// the page itself or one below it: /accounts isn't /account
export const isCurrent = (pathname: string, to: string) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`))
