import { useState } from 'react'
import { ChevronRight, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import CategoryIcon from './CategoryIcon'
import { FormMessage } from './Feedback'
import SectionCard from './SectionCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { normalizeKeyword } from '../lib/categorize'
import { keywordsOf, missingDefaults, type DefaultCategory } from '../lib/defaultCategories'
import { friendlyError } from '../lib/errors'
import { refreshAll } from '../lib/refresh'
import { supabase } from '../lib/supabase'
import type { Category, CategoryRule } from '../lib/types'

const HIDDEN_KEY = 'monetra:hidden-category-suggestions'

function readHidden(): string[] {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

// Monetra's recommended categories this account doesn't have yet, to add in one go (with their
// auto-categorize keywords). Nothing is added without a tap; "Not now" hides these suggestions.
// Folded into a one-line banner until you open it, so your own categories come first.
export default function SuggestedCategories({ categories, rules }: { categories: Category[]; rules: CategoryRule[] }) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(readHidden)
  const missing = missingDefaults(categories).filter((d) => !hidden.includes(d.name))
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (missing.length === 0) return null
  const chosen = missing.filter((d) => !unticked.has(d.name))

  function toggle(name: string, on: boolean) {
    setUnticked((all) => {
      const next = new Set(all)
      if (on) next.delete(name)
      else next.add(name)
      return next
    })
  }

  function notNow() {
    const next = [...hidden, ...missing.map((d) => d.name)]
    setHidden(next)
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next))
    } catch {
      // storage blocked: hidden for this visit only
    }
  }

  async function addChosen() {
    setBusy(true)
    setError('')
    const rows = chosen.map((d) => ({ name: d.name, type: d.type, color: d.color, kind: d.kind ?? 'normal' }))
    let { data, error: addError } = await supabase.from('categories').insert(rows).select('id, name, type')
    let kindsNote = ''
    if (addError && /\bkind\b/i.test(addError.message ?? '')) {
      // the kind column isn't there yet: add them anyway, counted as normal for now
      ;({ data, error: addError } = await supabase
        .from('categories')
        .insert(rows.map(({ kind: _kind, ...rest }) => rest))
        .select('id, name, type'))
      if (chosen.some((d) => d.kind)) kindsNote = ' Run the category-kinds database update so transfers and refunds stop counting as spending and income.'
    }
    if (addError) {
      setBusy(false)
      return setError(friendlyError(addError))
    }
    // their keywords, unless a rule for that keyword already exists
    const taken = new Set(rules.map((r) => normalizeKeyword(r.keyword)))
    const added = (data ?? []) as Pick<Category, 'id' | 'name' | 'type'>[]
    const newRules = added.flatMap((c) => {
      const d = chosen.find((x) => x.name === c.name && x.type === c.type)
      return d ? keywordsOf(d).filter((k) => !taken.has(k.keyword)).map((k) => ({ keyword: k.keyword, priority: k.priority, category_id: c.id })) : []
    })
    let rulesNote = ''
    if (newRules.length) {
      const { error: rulesError } = await supabase.from('category_rules').insert(newRules)
      rulesNote = rulesError ? ' Their auto-categorize keywords couldn’t be added.' : ` Added ${newRules.length} auto-categorize keywords too.`
    }
    setBusy(false)
    toast.success(`Added ${added.length} categor${added.length === 1 ? 'y' : 'ies'}`, { description: (rulesNote + kindsNote).trim() || undefined })
    setUnticked(new Set())
    await refreshAll()
  }

  const group = (type: DefaultCategory['type']) => missing.filter((d) => d.type === type)
  const count = `${missing.length} suggested categor${missing.length === 1 ? 'y' : 'ies'}`

  if (!open) {
    return (
      <Card className="py-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="flex items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange/20 text-brand-orange-ink">
            <Sparkles className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{count}</span>
            <span className="block truncate text-xs text-muted-foreground">Ready-made, with keywords so transactions sort themselves</span>
          </span>
          <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-primary">
            Review <ChevronRight className="size-4" aria-hidden="true" />
          </span>
        </button>
      </Card>
    )
  }

  return (
    <SectionCard
      title="Suggested categories"
      description="Monetra’s recommended list. Tick the ones you want; each comes with keywords so transactions sort themselves."
      icon={Sparkles}
      tone="orange"
      actions={
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={busy}>
          <X /> Close
        </Button>
      }
    >
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
        {(['expense', 'income'] as const).map((type) =>
          group(type).length ? (
            <div key={type}>
              <p className="mb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">{type === 'expense' ? 'Expenses' : 'Income'}</p>
              <ul className="divide-y divide-border/70">
                {group(type).map((d) => (
                  <li key={d.name}>
                    <label className="flex cursor-pointer items-center gap-3 py-2">
                      <Checkbox checked={!unticked.has(d.name)} onCheckedChange={(on) => toggle(d.name, on === true)} aria-label={`Add ${d.name}`} />
                      <CategoryIcon category={{ id: d.name, name: d.name, type: d.type, color: d.color }} className="size-9" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold">{d.name}</span>
                        <span className="block text-xs text-muted-foreground">{d.hint}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={addChosen} disabled={busy || chosen.length === 0}>
          <Sparkles /> {busy ? 'Adding…' : `Add ${chosen.length} categor${chosen.length === 1 ? 'y' : 'ies'}`}
        </Button>
        <Button variant="ghost" onClick={notNow} disabled={busy}>
          Not now
        </Button>
      </div>
      {error && <FormMessage className="mt-2">{error}</FormMessage>}
    </SectionCard>
  )
}
