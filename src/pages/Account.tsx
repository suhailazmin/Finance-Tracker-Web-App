import { useState, type FormEvent } from 'react'
import { BellRing, FileDown, KeyRound, SunMoon, UserRound, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { FormMessage } from '../components/Feedback'
import AppearanceCard from '../components/AppearanceCard'
import RemindersCard from '../components/RemindersCard'
import ExportData from '../components/ExportData'
import Field from '../components/Field'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { friendlyError } from '../lib/errors'
import { toast } from 'sonner'
import { useIsMobile } from '@/hooks/use-mobile'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const providerNames: Record<string, string> = { email: 'Email', google: 'Google' }

// the settings menu on a computer, as on shadcn-admin's settings pages
const sections: { value: string; label: string; icon: LucideIcon }[] = [
  { value: 'profile', label: 'Sign-in', icon: UserRound },
  { value: 'reminders', label: 'Reminders', icon: BellRing },
  { value: 'appearance', label: 'Appearance', icon: SunMoon },
  { value: 'data', label: 'Your data', icon: FileDown },
]

// Also the landing page for "Forgot password?" reset links
export default function Account() {
  const { session } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const wide = !useIsMobile()
  // in the address, so a refresh or a link (/account?section=reminders) keeps it
  const [params, setParams] = useSearchParams()
  const section = sections.find((s) => s.value === params.get('section'))?.value ?? 'profile'
  const setSection = (next: string) => setParams(next === 'profile' ? {} : { section: next }, { replace: true })

  const user = session?.user
  const providers = user?.app_metadata.providers as string[] | undefined

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      setError(friendlyError(error, { keepUnknown: true }))
    } else {
      setError('')
      toast.success('Password saved', { description: 'You can now sign in with your email and password.' })
      setPassword('')
      setConfirm('')
    }
  }

  const signIn = (
    <>
      <SectionCard title="Signed in as" description={user?.email} icon={UserRound}>
        {providers && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Sign-in methods:
            {providers.map((p) => (
              <Badge key={p} variant="secondary">
                {providerNames[p] ?? p}
              </Badge>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Set or change password"
        icon={KeyRound}
        tone="orange"
        description="After this you can sign in with your email and password, without waiting for an email link."
      >
        <form onSubmit={handleSubmit} className="space-y-4 sm:max-w-sm">
          <Field label="New password" hint="At least 8 characters.">
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm new password">
            <Input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save password'}
          </Button>
          {error && <FormMessage>{error}</FormMessage>}
        </form>
      </SectionCard>
    </>
  )

  // phones: everything on one page
  if (!wide) {
    return (
      <div className="max-w-3xl space-y-6">
        <PageHeader title="Account" />
        {signIn}
        <RemindersCard />
        <AppearanceCard />
        <ExportData />
      </div>
    )
  }

  // computers: a menu on the left, one part at a time on the right
  return (
    <div className="space-y-6">
      <PageHeader title="Account" description="How you sign in, your reminders, how Monetra looks, and your data." />
      <Tabs value={section} onValueChange={setSection} orientation="vertical" className="grid grid-cols-[13rem_minmax(0,1fr)] items-start gap-8">
        <TabsList variant="line" aria-label="Account settings" className="sticky top-24 w-full items-stretch">
          {sections.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-9 px-3 font-semibold after:hidden data-active:bg-sidebar-accent! data-active:text-sidebar-accent-foreground"
            >
              <Icon /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="max-w-3xl">
          <TabsContent value="profile" className="space-y-6">
            {signIn}
          </TabsContent>
          <TabsContent value="reminders">
            <RemindersCard />
          </TabsContent>
          <TabsContent value="appearance">
            <AppearanceCard />
          </TabsContent>
          <TabsContent value="data">
            <ExportData />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
