import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { startOfMonth } from 'date-fns'
import { ChevronsUpDown, LogOut } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { accountLink, isCurrent, navGroups } from '../lib/nav'
import { firstNameFromEmail } from '../lib/name'
import { useBudgets } from '../hooks/useBudgets'
import monetraIcon from '../assets/monetra-icon.png'

// Desktop sidebar, after shadcn-admin: the app at the top, pages in groups, you at the bottom.
// It folds down to icons (the edge, the header button, or Ctrl/⌘+B) and remembers that.
export default function AppSidebar({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const { pathname } = useLocation()
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Monetra">
              <Link to="/">
                <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-brand-forest">
                  <img src={monetraIcon} alt="" width={28} height={28} className="size-7" />
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-base font-extrabold tracking-tight text-brand-forest dark:text-primary">Monetra</span>
                  <span className="truncate text-xs text-muted-foreground">Personal finance</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Main">
          {navGroups.map((group) => (
            <SidebarGroup key={group.title}>
              <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
              <SidebarMenu>
                {group.links.map(({ to, label, icon: Icon }) => {
                  const current = isCurrent(pathname, to)
                  return (
                    <SidebarMenuItem key={to}>
                      <SidebarMenuButton asChild isActive={current} tooltip={label} className="font-semibold data-active:font-bold">
                        <Link to={to} aria-current={current ? 'page' : undefined}>
                          <Icon />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter>
        {/* re-checked on every page change, so it goes away once a budget is set */}
        {pathname !== '/budgets' && <BudgetTip key={pathname} />}
        <NavUser email={email} onSignOut={onSignOut} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

function NavUser({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const { pathname } = useLocation()
  const name = firstNameFromEmail(email) || 'You'
  const avatar = (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-orange text-sm font-extrabold text-brand-ink uppercase">
      {email.charAt(0) || '?'}
    </span>
  )
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label="Account menu"
              isActive={isCurrent(pathname, accountLink.to)}
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              {avatar}
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-bold">{name}</span>
                <span className="truncate text-xs text-muted-foreground">{email}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" sideOffset={8} className="w-60 rounded-xl">
            <DropdownMenuLabel className="flex items-center gap-2 font-normal">
              {avatar}
              <span className="grid min-w-0 text-sm leading-tight">
                <span className="truncate font-bold">{name}</span>
                <span className="truncate text-xs text-muted-foreground">{email}</span>
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to={accountLink.to}>
                <accountLink.icon /> {accountLink.label}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onSignOut}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

// Sidebar tip, like a promo panel: shown only while this month has no budgets, and not when the
// sidebar is folded down to icons
function BudgetTip() {
  const { state } = useSidebar()
  const [month] = useState(() => startOfMonth(new Date()))
  const { budgets, loading } = useBudgets(month)
  if (state === 'collapsed' || loading || budgets.length > 0) return null
  return (
    <div className="relative overflow-hidden rounded-xl bg-brand-ink p-4 text-white">
      <span className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-white/5" aria-hidden="true" />
      <span className="pointer-events-none absolute -right-2 bottom-10 size-14 rounded-full bg-brand-orange/20" aria-hidden="true" />
      <img src={monetraIcon} alt="" width={40} height={40} className="relative size-10" />
      <p className="relative mt-2 text-sm font-bold">Stay on track</p>
      <p className="relative mt-1 text-xs leading-relaxed text-white/75">
        Set a monthly limit for each category and Monetra warns you before you overspend.
      </p>
      <Button asChild size="sm" className="relative mt-3 bg-brand-orange font-bold text-brand-ink hover:bg-brand-orange/90">
        <Link to="/budgets">Set budgets</Link>
      </Button>
    </div>
  )
}
