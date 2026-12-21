import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { FormMessage } from './Feedback'
import MigrationNotice from './MigrationNotice'
import SectionCard from './SectionCard'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { disableReminders, enableReminders, pushSupport, savedPrefs, testNotification, updateReminderPrefs, type ReminderPrefs } from '../lib/push'
import { supabase } from '../lib/supabase'
import migrationSql from '../../supabase/migrations/20261204_reminders.sql?raw'

// Account page: turn bill and budget reminders on or off for this device
export default function RemindersCard() {
  const support = pushSupport()
  const [missingTable, setMissingTable] = useState(false)
  const [on, setOn] = useState<boolean | null>(null) // null while checking
  const [prefs, setPrefs] = useState<ReminderPrefs>({ bills: true, budgets: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    ;(async () => {
      const probe = await supabase.from('push_subscriptions').select('id', { count: 'exact', head: true })
      if (ignore) return
      if (probe.error && /push_subscriptions|PGRST205|42P01/.test(`${probe.error.message} ${probe.error.code}`)) {
        setMissingTable(true)
        return
      }
      const saved = support === 'ok' ? await savedPrefs().catch(() => null) : null
      if (ignore) return
      setOn(Boolean(saved))
      if (saved) setPrefs(saved)
    })()
    return () => {
      ignore = true
    }
  }, [support])

  if (missingTable) return <MigrationNotice what="Reminders" file="supabase/migrations/20261204_reminders.sql" sql={migrationSql} />

  async function run(action: () => Promise<string | undefined>, success?: string) {
    setBusy(true)
    setError('')
    const message = await action()
    setBusy(false)
    // messages arrive already in plain words (src/lib/push.ts)
    if (message) setError(message)
    else if (success) toast.success(success)
    return !message
  }

  async function togglePref(key: keyof ReminderPrefs, value: boolean) {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    if (on) await run(() => updateReminderPrefs(next))
  }

  return (
    <SectionCard
      title="Reminders"
      description="A notification on this device in the morning when a bill is due tomorrow, or a budget is nearly used up."
      icon={BellRing}
    >
      {support === 'not-configured' ? (
        <p className="text-sm text-muted-foreground">
          Reminders aren’t set up for this copy of Monetra yet. Whoever runs it needs to add the reminder keys (see docs/reminders.md in the Monetra code).
        </p>
      ) : support === 'needs-install' ? (
        <p className="text-sm text-muted-foreground">
          On iPhone and iPad, only apps on the Home Screen can show notifications. Tap <strong>Share → Add to Home Screen</strong>, open Monetra from
          there, then come back here.
        </p>
      ) : support === 'unsupported' ? (
        <p className="text-sm text-muted-foreground">This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari on a recent phone.</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">
            {on === null ? 'Checking…' : on ? <span className="font-semibold text-primary">On for this device.</span> : 'Off for this device.'}
          </p>
          <div className="space-y-2">
            {(
              [
                ['bills', 'Bills due tomorrow', 'From your Recurring items, e.g. “TNB electricity is due tomorrow”'],
                ['budgets', 'Budgets nearly used up', 'At 90% of a limit, and again if you go over'],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className="flex cursor-pointer items-start gap-3 py-1">
                <Checkbox className="mt-0.5" checked={prefs[key]} onCheckedChange={(v) => togglePref(key, v === true)} disabled={busy} />
                <span className="text-sm">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {on ? (
              <>
                <Button variant="outline" disabled={busy} onClick={() => run(async () => testNotification().then(() => undefined, (e: Error) => e.message))}>
                  Send a test
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={async () => {
                    if (await run(disableReminders, 'Reminders turned off')) setOn(false)
                  }}
                >
                  Turn off
                </Button>
              </>
            ) : (
              <Button
                disabled={busy || on === null || (!prefs.bills && !prefs.budgets)}
                onClick={async () => {
                  if (await run(() => enableReminders(prefs), 'Reminders are on')) {
                    setOn(true)
                    void testNotification().catch(() => undefined)
                  }
                }}
              >
                <BellRing /> {busy ? 'Turning on…' : 'Turn on reminders'}
              </Button>
            )}
          </div>
          {error && <FormMessage>{error}</FormMessage>}
        </div>
      )}
    </SectionCard>
  )
}
