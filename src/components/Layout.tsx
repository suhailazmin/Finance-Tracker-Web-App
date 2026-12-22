import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, CloudOff, Ellipsis, LogOut, Monitor, Moon, Plus, Search, Sun } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import ConfirmDialog from './ConfirmDialog'
import HideAmountsButton from './HideAmountsButton'
import AppSidebar from './AppSidebar'
import CommandMenu, { SearchButton } from './CommandMenu'
import { runRecurringOnce } from '../lib/recurringRunner'
import { useOnline } from '../lib/online'
import { setThemePref, useTheme, type ThemePref } from '../lib/theme'
import { flushOutbox, usePending } from '../lib/outbox'
import { refreshAll } from '../lib/refresh'
import { accountLink, isCurrent, moreLinks, tabLinks, type NavLink as NavItem } from '../lib/nav'
import { toast } from 'sonner'
import PageLoading from './PageLoading'
import PullToRefresh from './PullToRefresh'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import monetraIcon from '../assets/monetra-icon.png'
import { friendlyError } from '../lib/errors'

// the sidebar remembers being folded down to icons (shadcn's sidebar saves this cookie)
const sidebarOpen = () => !document.cookie.split('; ').includes('sidebar_state=false')

export default function Layout() {
  const { session } = useAuth()
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const online = useOnline()
  const { dark } = useTheme()
  const pending = usePending(session?.user.id)

  useEffect(() => {
    // add any recurring items that have come due (once per app launch)
    runRecurringOnce()
    // send anything added offline last time
    void flushOutbox()

    async function onOnline() {
      const { sent } = await flushOutbox()
      if (sent === 0) await refreshAll() // flushOutbox already refreshed if it sent something
      toast.success('Back online', {
        description: sent ? `Added ${sent} transaction${sent === 1 ? '' : 's'} you saved offline.` : 'Showing the latest data.',
      })
    }
    function onOffline() {
      toast('You’re offline', {
        description: 'Showing your last saved data. New transactions will sync when you’re back.',
      })
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // A patchy connection doesn't always fire "online", so while anything is waiting, try again
  // when the app comes back into view and every 30 seconds
  const waiting = pending.some((p) => !p.error)
  useEffect(() => {
    if (!waiting) return
    const retry = () => {
      if (navigator.onLine && document.visibilityState === 'visible') void flushOutbox()
    }
    document.addEventListener('visibilitychange', retry)
    const timer = setInterval(retry, 30_000)
    return () => {
      document.removeEventListener('visibilitychange', retry)
      clearInterval(timer)
    }
  }, [waiting])
  const email = session?.user.email ?? ''
  const { pathname } = useLocation()
  const moreActive = moreLinks.some((l) => isCurrent(pathname, l.to))
  const signOut = () => setConfirmSignOut(true)

  // desktop header: see-through at the top of the page, frosted with a shadow once you scroll
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const status = (!online || pending.length > 0) && (
    <span
      role="status"
      title={online ? 'Waiting to send transactions added offline' : 'No connection: showing your last saved data'}
      className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold whitespace-nowrap lg:bg-brand-orange/20 lg:text-brand-orange-ink"
    >
      <CloudOff className="size-3.5" aria-hidden="true" />
      {/* phones: icon + count only, so the header doesn't overflow */}
      <span className="sr-only sm:not-sr-only">
        {online ? '' : 'Offline'}
        {pending.length > 0 && `${online ? '' : ' · '}${pending.length} to sync`}
      </span>
      {pending.length > 0 && (
        <span className="sm:hidden" aria-hidden="true">
          {pending.length}
        </span>
      )}
    </span>
  )

  return (
    // Layout after shadcn-admin: on desktop a sidebar that folds to icons, with the page in a
    // rounded panel beside it; phones and tablets keep the green header and the bottom tab bar
    // (tooltips name each page while the sidebar is folded down to icons)
    <TooltipProvider delayDuration={200}>
      <SidebarProvider defaultOpen={sidebarOpen()}>
        <a
          href="#main"
          className="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-transform focus-visible:translate-y-0"
        >
          Skip to content
        </a>
        <AppSidebar email={email} onSignOut={signOut} />

        <SidebarInset className="app-backdrop min-w-0">
          {/* ---------- Header: green on phones, part of the page on desktop ---------- */}
          <header
            className={cn(
              'sticky top-0 z-10 bg-brand-forest pt-[env(safe-area-inset-top)] text-white transition-shadow lg:rounded-t-xl lg:bg-transparent lg:text-foreground',
              scrolled && 'lg:bg-background/80 lg:shadow-sm lg:backdrop-blur-lg'
            )}
          >
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 lg:max-w-none lg:px-6">
              <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight lg:hidden">
                <img src={monetraIcon} alt="" width={36} height={36} className="size-9 rounded-full bg-white/90 p-0.5" />
                Monetra
              </Link>

              {/* desktop: fold the sidebar, then search */}
              <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
                <SidebarTrigger variant="outline" className="size-9 rounded-lg" aria-label="Show or hide the sidebar" />
                <Separator orientation="vertical" className="h-6!" />
                <SearchButton onClick={() => setSearchOpen(true)} />
              </div>

              <div className="flex items-center gap-1">
                {status}
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search"
                  className="relative flex size-9 items-center justify-center rounded-full transition-colors outline-none after:absolute after:-inset-1.5 hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
                >
                  <Search className="size-[18px]" aria-hidden="true" />
                </button>
                <HideAmountsButton className="hover:bg-white/10 lg:rounded-lg lg:text-muted-foreground lg:hover:bg-muted lg:hover:text-foreground" />
                <ThemeSwitch />

                {/* phones: you and your settings; on desktop this lives at the foot of the sidebar */}
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="flex items-center gap-1.5 rounded-full p-1 pr-1.5 outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
                    aria-label="Account menu"
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-brand-orange text-sm font-extrabold text-brand-ink uppercase">
                      {email.charAt(0) || '?'}
                    </span>
                    <ChevronDown className="size-4 opacity-70" aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 rounded-xl">
                    <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{email}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to={accountLink.to}>
                        <accountLink.icon /> {accountLink.label}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setThemePref(dark ? 'light' : 'dark')}>
                      {dark ? <Sun /> : <Moon />} {dark ? 'Light mode' : 'Dark mode'}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={signOut}>
                      <LogOut /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          <PullToRefresh />

          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(6rem+max(0.75rem,env(safe-area-inset-bottom)))] outline-none lg:px-8 lg:pt-4 lg:pb-12"
          >
            {/* keyed by page, so each page's sections rise in when you open it (index.css "Motion") */}
            <div key={pathname} className="page-enter">
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </SidebarInset>

        {/* ---------- Phone: floating tab bar with the add button inside ---------- */}
        <nav
          className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] min-[360px]:px-4 lg:hidden"
          aria-label="Main"
        >
          <div className="mx-auto flex h-16 max-w-sm items-center justify-between gap-0.5 rounded-full bg-brand-ink px-1.5 shadow-xl shadow-brand-ink/30 ring-1 ring-white/10 min-[360px]:px-2">
            {tabLinks.slice(0, 2).map((l) => (
              <TabLink key={l.to} {...l} />
            ))}
            <Link
              to="/transactions#add"
              aria-label="Add transaction"
              className="group/add flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-orange text-brand-ink shadow-md shadow-black/20 transition-transform outline-none focus-visible:ring-3 focus-visible:ring-white/60 active:scale-90"
            >
              <Plus
                className="size-6 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-active/add:rotate-90"
                strokeWidth={2.5}
                aria-hidden="true"
              />
            </Link>
            <TabLink {...tabLinks[2]} />
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  'flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold tracking-tight transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/50',
                  moreActive ? 'bg-white/12 text-brand-sage' : 'text-white/55 hover:text-white'
                )}
              >
                <Ellipsis className="size-5" aria-hidden="true" />
                More
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end" sideOffset={12} className="w-72 rounded-2xl p-1.5">
                {moreLinks.map(({ to, label, hint, icon: Icon }) => (
                  <DropdownMenuItem key={to} asChild className="gap-3 rounded-xl px-2.5 py-2">
                    <Link to={to} aria-current={isCurrent(pathname, to) ? 'page' : undefined}>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold">{label}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </nav>

        <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} onSignOut={signOut} />

        <ConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          icon={LogOut}
          title="Sign out of Monetra?"
          description={
            pending.length > 0
              ? `${pending.length} transaction${pending.length === 1 ? '' : 's'} you added offline ${pending.length === 1 ? 'hasn’t' : 'haven’t'} synced yet. ${pending.length === 1 ? 'It stays' : 'They stay'} on this device and will sync next time you sign in here.`
              : 'You’ll need to sign in again to see your transactions, budgets and goals.'
          }
          confirmLabel="Sign out"
          destructive
          onConfirm={async () => {
            const { error } = await supabase.auth.signOut()
            return friendlyError(error) || undefined
          }}
        />
      </SidebarProvider>
    </TooltipProvider>
  )
}

// Desktop header: Light, Dark or match the device, like shadcn-admin's theme switch
function ThemeSwitch() {
  const { pref, dark } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Theme"
        className="hidden size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 lg:flex"
      >
        {dark ? <Moon className="size-[18px]" aria-hidden="true" /> : <Sun className="size-[18px]" aria-hidden="true" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-xl">
        <DropdownMenuRadioGroup value={pref} onValueChange={(v) => setThemePref(v as ThemePref)}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> Match this device
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TabLink({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          'flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold tracking-tight whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/50',
          isActive ? 'bg-white/12 text-brand-sage' : 'text-white/55 hover:text-white'
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* the icon hops when its tab becomes the current one */}
          <Icon className={cn('size-5', isActive && 'tab-pop')} aria-hidden="true" />
          {label}
        </>
      )}
    </NavLink>
  )
}
