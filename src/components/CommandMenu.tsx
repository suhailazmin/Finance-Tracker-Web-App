import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Eye, EyeOff, Landmark, LogOut, Monitor, Moon, PiggyBank, Plus, Repeat, Search, Sun } from 'lucide-react'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { cn } from '@/lib/utils'
import { accountLink, navGroups } from '../lib/nav'
import { setThemePref } from '../lib/theme'
import { setAmountsHidden, useAmountsHidden } from '../lib/privacy'

const newThings = [
  { to: '/accounts#add', label: 'Add an account', icon: Landmark },
  { to: '/accounts#move', label: 'Move money', icon: ArrowLeftRight },
  { to: '/goals#add', label: 'New goal', icon: PiggyBank },
  { to: '/recurring#add', label: 'New recurring item', icon: Repeat },
]

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

// Search to jump to any page or do a quick action. Opens with ⌘K / Ctrl+K, or the search button.
export default function CommandMenu({
  open,
  onOpenChange,
  onSignOut,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSignOut: () => void
}) {
  const navigate = useNavigate()
  const hidden = useAmountsHidden()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const run = (action: () => void) => () => {
    onOpenChange(false)
    action()
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search Monetra" description="Go to a page or do a quick action">
      {/* this shadcn version leaves the Command root to the caller */}
      <Command>
        <CommandInput placeholder="Type a page or an action…" />
        <CommandList>
          <CommandEmpty>Nothing matches that.</CommandEmpty>
          <CommandGroup heading="Quick actions">
            <CommandItem onSelect={run(() => navigate('/transactions#add'))}>
              <Plus /> Add transaction
            </CommandItem>
            {/* each opens that page's form (a panel on a computer, the form in the page on a phone) */}
            {newThings.map(({ to, label, icon: Icon }) => (
              <CommandItem key={to} onSelect={run(() => navigate(to))}>
                <Icon /> {label}
              </CommandItem>
            ))}
            <CommandItem onSelect={run(() => setAmountsHidden(!hidden))}>
              {hidden ? <Eye /> : <EyeOff />} {hidden ? 'Show amounts' : 'Hide amounts'}
            </CommandItem>
          </CommandGroup>
          {navGroups.map((group) => (
            <CommandGroup key={group.title} heading={group.title}>
              {group.links.map(({ to, label, hint, icon: Icon }) => (
                <CommandItem key={to} value={`${label} ${hint}`} onSelect={run(() => navigate(to))}>
                  <Icon /> {label}
                  <span className="ml-2 truncate text-xs text-muted-foreground">{hint}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading="Theme">
            <CommandItem onSelect={run(() => setThemePref('light'))}>
              <Sun /> Light mode
            </CommandItem>
            <CommandItem onSelect={run(() => setThemePref('dark'))}>
              <Moon /> Dark mode
            </CommandItem>
            <CommandItem onSelect={run(() => setThemePref('system'))}>
              <Monitor /> Match this device
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="You">
            <CommandItem onSelect={run(() => navigate(accountLink.to))}>
              <accountLink.icon /> {accountLink.label}
              <span className="ml-2 truncate text-xs text-muted-foreground">{accountLink.hint}</span>
            </CommandItem>
            <CommandItem onSelect={run(onSignOut)}>
              <LogOut /> Sign out
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

// The header's search box (desktop) or search icon (phones); both open the menu above
export function SearchButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-keyshortcuts="Meta+K Control+K"
      className={cn(
        'group relative flex h-9 w-full max-w-64 items-center gap-2 rounded-lg border border-input bg-card/60 pr-14 pl-2.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        className
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">Search</span>
      <kbd className="pointer-events-none absolute top-1/2 right-1.5 flex h-5 -translate-y-1/2 items-center gap-0.5 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium select-none">
        {isMac ? <span className="text-xs">⌘</span> : 'Ctrl '}K
      </kbd>
    </button>
  )
}
