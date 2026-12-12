import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Pencil, Search, Trash2 } from 'lucide-react'
import CategoryIcon from './CategoryIcon'
import DetailsSheet, { DetailList, DetailRow as Row } from './DetailsSheet'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatRM } from '../lib/format'
import { sourceText } from '../lib/sourceText'
import { amountLook, kindsOf } from '../lib/totals'
import type { Category, Transaction } from '../lib/types'

type Props = {
  transaction: Transaction | null
  category?: Category
  accountText?: string // "Maybank", or "Maybank → ASB" for a transfer
  goalName?: string
  // search link for "more from this merchant"
  merchant: { label: string; to: string }
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onDelete: () => void
}

// Everything about one transaction: a bottom sheet on phones, a centred dialog on larger screens
export default function TransactionDetails({ transaction, category, accountText, goalName, merchant, onOpenChange, onEdit, onDelete }: Props) {
  // keep showing the last one while the sheet slides away
  const [last, setLast] = useState(transaction)
  if (transaction && transaction !== last) setLast(transaction)
  const t = transaction ?? last
  if (!t) return null
  // the category decides whether it counts as a transfer or refund
  const look = amountLook(t, category ? kindsOf([category]) : new Map())
  return (
    <DetailsSheet
      open={transaction !== null}
      onOpenChange={onOpenChange}
      icon={<CategoryIcon category={category} className="size-11" />}
      title={t.description}
      description={format(parseISO(t.date), 'EEEE, d MMMM yyyy')}
    >
      <p className={cn('mt-4 text-3xl font-extrabold tracking-tight', look.className)}>
        {look.sign}
        {formatRM(t.amount)}
      </p>

      <DetailList>
        <Row label="Type">{look.label}</Row>
        <Row label="Category">{t.to_account_id ? 'Transfer between your accounts' : (category?.name ?? 'Uncategorized')}</Row>
        {accountText && <Row label={t.to_account_id ? 'Moved' : 'Account'}>{accountText}</Row>}
        {goalName && <Row label="Savings goal">{t.type === 'income' ? `Taken from ${goalName}` : `Counts towards ${goalName}`}</Row>}
        <Row label="Date">{format(parseISO(t.date), 'd MMM yyyy')}</Row>
        <Row label="Source">{sourceText(t.source)}</Row>
        {t.sync_error && <Row label="Couldn’t sync">{t.sync_error}</Row>}
        {t.created_at && <Row label="Added on">{format(parseISO(t.created_at), 'd MMM yyyy, h:mm a')}</Row>}
      </DetailList>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button onClick={onEdit}>
          <Pencil /> Edit
        </Button>
        <Button variant="outline" onClick={onDelete} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
          <Trash2 /> Delete
        </Button>
        <Button asChild variant="ghost" className="text-primary hover:text-primary">
          <Link to={merchant.to} onClick={() => onOpenChange(false)}>
            <Search /> {merchant.label}
          </Link>
        </Button>
      </div>
    </DetailsSheet>
  )
}
