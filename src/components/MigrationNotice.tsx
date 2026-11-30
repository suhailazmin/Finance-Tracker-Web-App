import { useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import SectionCard from './SectionCard'
import { Button } from '@/components/ui/button'

// "Run this SQL once in Supabase" for features that need a new table or column
export default function MigrationNotice({ what, file, sql }: { what: string; file: string; sql: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <SectionCard title="One-time setup needed" description={`${what} need a small update to your Supabase database.`} icon={DatabaseZap} tone="orange">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Open your project in the Supabase dashboard.</li>
        <li>
          Go to <strong>SQL Editor → New query</strong>.
        </li>
        <li>
          Paste the SQL below (it’s <code className="text-xs">{file}</code>) and click <strong>Run</strong>, then refresh this page.
        </li>
      </ol>
      <div className="relative mt-4">
        <pre className="max-h-64 overflow-auto rounded-xl bg-brand-ink p-4 text-xs leading-relaxed text-brand-ivory">{sql}</pre>
        <Button
          size="sm"
          variant="secondary"
          className="absolute top-2 right-2"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(sql)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            } catch {
              // clipboard blocked: the text can still be selected by hand
            }
          }}
        >
          {copied ? 'Copied' : 'Copy SQL'}
        </Button>
      </div>
    </SectionCard>
  )
}
