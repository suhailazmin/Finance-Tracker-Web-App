import { useState } from 'react'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { ChevronRight, Wallet } from 'lucide-react'
import monetraIcon from '../assets/monetra-icon.png'
import { formatRM } from '../lib/format'
import CountUp from './CountUp'
import HideAmountsButton from './HideAmountsButton'
import InfoTip from './InfoTip'

// The money you have across your accounts (minus what's owed on cards)
export type Balance = { state: 'loading' | 'none' | 'ready'; total: number; owed: number; count: number }

// Green card: your total balance as the headline number, with this month in one sentence above it
type Props = { month: Date; surplus: number; income: number; expenses: number; current: boolean; balance: Balance }

export default function DashboardHero({ month, surplus, income, expenses, current, balance }: Props) {
  // read the clock once, when the banner first appears
  const [hour] = useState(() => new Date().getHours())
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <section className="relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-brand-forest to-brand-leaf p-5 text-white shadow-xl shadow-brand-forest/25 sm:min-h-52 sm:p-6">
      {/* soft decorative shapes */}
      <span className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-white/10" aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-brand-orange/15" aria-hidden="true" />

      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white/85">{greeting} 👋</p>
          <p className="mt-0.5 text-xs text-white/75">
            {income === 0 && expenses === 0 ? (
              <>Nothing recorded {current ? 'yet ' : ''}in {format(month, 'MMMM')}.</>
            ) : (
              <>
                You earned <strong className="text-white">{formatRM(income)}</strong> and spent{' '}
                <strong className="text-white">{formatRM(expenses)}</strong> {current ? 'so far in' : 'in'} {format(month, 'MMMM')}.
              </>
            )}
          </p>
        </div>
        {/* bobs gently; a tap makes it wiggle (index.css "Motion") */}
        <img
          src={monetraIcon}
          alt=""
          width={96}
          height={96}
          className="mascot size-12 shrink-0 rotate-6 cursor-pointer drop-shadow-xl select-none sm:size-20"
          draggable={false}
          onPointerDown={(e) => {
            const img = e.currentTarget
            img.classList.remove('wiggle')
            void img.offsetWidth // restart the wiggle if it's tapped again mid-way
            img.classList.add('wiggle')
          }}
          onAnimationEnd={(e) => e.animationName === 'wiggle' && e.currentTarget.classList.remove('wiggle')}
        />
      </div>

      <div className="relative mt-2 sm:mt-4">
        <div className="flex items-center gap-1.5">
          <p className="text-sm text-white/75">Total balance</p>
          <InfoTip term="totalBalance" className="text-white" />
          <HideAmountsButton className="size-7 text-white/80 hover:bg-white/15 hover:text-white [&_svg]:size-4" />
        </div>
        {balance.state === 'ready' ? (
          <>
            <p className="text-[2rem] leading-tight font-extrabold tracking-tight sm:text-[2.75rem]">
              {balance.total < 0 ? '−' : ''}
              <CountUp value={Math.abs(balance.total)} duration={1100} />
            </p>
            <Link
              to="/accounts"
              className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm transition-colors hover:bg-white/25 sm:mt-3"
            >
              <Wallet className="size-3.5 shrink-0" aria-hidden="true" />
              Across {balance.count} account{balance.count === 1 ? '' : 's'}
              {balance.owed > 0 && <> · {formatRM(balance.owed)} owed on cards</>}
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </>
        ) : balance.state === 'none' ? (
          <>
            <p className="text-lg leading-snug font-extrabold sm:text-xl">Add your accounts to see how much you have</p>
            <Link
              to="/accounts"
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-sm font-bold text-brand-forest transition-colors hover:bg-white/90 sm:mt-3"
            >
              Add accounts <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
            {(income > 0 || expenses > 0) && (
              <p className="mt-2 text-xs text-white/75">
                {format(month, 'MMMM')}
                {current ? ' so far' : ''}: {surplus < 0 ? `${formatRM(-surplus)} more spent than earned` : `${formatRM(surplus)} left over`}
              </p>
            )}
          </>
        ) : (
          <p className="text-[2rem] leading-tight font-extrabold tracking-tight text-white/50 sm:text-[2.75rem]" aria-label="Loading">
            …
          </p>
        )}
      </div>
    </section>
  )
}
