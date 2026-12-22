import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addMonths, format, getDaysInMonth, startOfMonth } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChartBar, ChartColumn, Percent, PiggyBank, Plus, ReceiptText, Target } from 'lucide-react'
import BudgetSummary from '../components/BudgetSummary'
import DashboardHero from '../components/DashboardHero'
import DueRecurring from '../components/DueRecurring'
import EmptyState from '../components/EmptyState'
import AccountsSummary from '../components/AccountsSummary'
import { useAccounts } from '../hooks/useAccounts'
import ForecastCard from '../components/ForecastCard'
import GettingStarted from '../components/GettingStarted'
import PrioritiesCard from '../components/PrioritiesCard'
import { ErrorAlert } from '../components/Feedback'
import GoalsSummary from '../components/GoalsSummary'
import MonthPicker from '../components/MonthPicker'
import PageHeader from '../components/PageHeader'
import RecentTransactions from '../components/RecentTransactions'
import SectionCard from '../components/SectionCard'
import CountUp from '../components/CountUp'
import StatTile, { type Delta } from '../components/StatTile'
import CategoryBreakdown from '../components/charts/CategoryBreakdown'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { useMonthlyTotals } from '../hooks/useMonthlyTotals'
import { useRecurring } from '../hooks/useRecurring'
import { useSavingsGoals } from '../hooks/useSavingsGoals'
import { useTransactions } from '../hooks/useTransactions'
import { monthProgress } from '../lib/budget'
import { chartColors } from '../lib/chartTheme'
import { forecastMonth, isCurrentMonth } from '../lib/forecast'
import { buildPriorities } from '../lib/priorities'
import { dueToConfirm } from '../lib/recurring'
import { formatRM } from '../lib/format'
import { sumRM } from '../lib/money'
import { countsAsTransfer, forTotals, kindsOf, totalsOf } from '../lib/totals'

// The chart library is the heaviest part of the dashboard, so the charts load just after
// the page appears (the surplus and tiles show first)
const DailySpendingChart = lazy(() => import('../components/charts/DailySpendingChart'))
const MonthlyTrendChart = lazy(() => import('../components/charts/MonthlyTrendChart'))
const chartPlaceholder = <div className="h-56 animate-pulse rounded-xl bg-muted/60" aria-hidden="true" />

export default function Dashboard() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  // Overview, or the longer view (Trends); in the address so Back and a refresh keep it
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'trends' ? 'trends' : 'overview'
  const setView = (next: string) => setParams(next === 'trends' ? { view: 'trends' } : {}, { replace: true })
  const { categories } = useCategories()
  const { transactions, loading, error } = useTransactions(month)
  // read the clock once; the forecast only applies to the month we're in
  const [today] = useState(() => new Date())
  const current = isCurrentMonth(month, today)
  const { totals, previousThroughDay } = useMonthlyTotals(month, 6, current ? today.getDate() : undefined)
  const { budgets } = useBudgets(month)
  // progressComplete is false when the transfers linked to goals didn't load: their progress is then
  // only the hand-entered part, so it isn't shown or used as if it were the whole
  const { goals, progressComplete } = useSavingsGoals()
  const goalsSummary = progressComplete ? (
    <GoalsSummary goals={goals} />
  ) : (
    <p className="text-sm text-muted-foreground">
      Couldn’t load the transfers linked to your goals, so their progress isn’t shown. Pull down to refresh.
    </p>
  )
  const { items: recurring } = useRecurring()
  const accounts = useAccounts()
  const showForecast = current && !loading

  // transfers between your own accounts aren't spending or income, and refunds lower spending
  // (src/lib/totals.ts); lists still show every transaction as it is
  const kinds = kindsOf(categories)
  const counted = forTotals(transactions, kinds)
  const countedRecurring = recurring.filter((r) => !countsAsTransfer(r, kinds))
  const { income, expenses, surplus, refunds, transfersOut } = totalsOf(transactions, kinds)
  // all of last month: what the month-end forecast is set against
  const lastMonth = addMonths(month, -1)
  const fullPrevious = totals.at(-2)
  const fullPreviousName = format(lastMonth, 'MMMM')
  // the tiles compare like with like: a month that's still going against the same days last month
  // ("1–11 Nov"), so 11 days of spending don't look small next to all 30 of November's
  const sameDays = current && today.getDate() < getDaysInMonth(lastMonth)
  const previous = sameDays ? (previousThroughDay ?? undefined) : fullPrevious
  const previousName = !sameDays
    ? fullPreviousName
    : today.getDate() === 1
      ? `1 ${format(lastMonth, 'MMM')}`
      : `1–${today.getDate()} ${format(lastMonth, 'MMM')}`
  const previousIn = sameDays ? `for ${previousName}` : `in ${previousName}`
  const monthName = format(month, 'MMMM yyyy')

  const rate = income > 0 ? Math.round((surplus / income) * 100) : null
  const previousRate = previous && previous.income > 0 ? Math.round(((previous.income - previous.expenses) / previous.income) * 100) : null
  const goalsSaved = sumRM(goals.map((g) => g.current_amount))
  const empty = !loading && transactions.length === 0
  // the priorities and forecast only make sense for the month in progress, with something recorded
  const thisMonth = showForecast && !empty

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        // on phones the month picker right below already says which month
        description={<span className="hidden sm:inline">Your money in {monthName}</span>}
        actions={
          <div className="flex items-center gap-2">
            <MonthPicker month={month} onChange={setMonth} />
            {/* phones have the + in the tab bar */}
            <Button asChild className="hidden sm:inline-flex">
              <Link to="/transactions#add">
                <Plus /> Add transaction
              </Link>
            </Button>
          </div>
        }
      />

      {error && <ErrorAlert message={error} />}

      {/* tabs, as on shadcn-admin's dashboard: this month first, the longer view a tap away (its
          charts only load when it's opened) */}
      <Tabs value={view} onValueChange={setView} className="gap-6">
        <TabsList aria-label="Dashboard view" className="h-10! w-full sm:h-9! sm:w-fit">
          <TabsTrigger value="overview" className="px-4 font-semibold">
            Overview
          </TabsTrigger>
          <TabsTrigger value="trends" className="px-4 font-semibold">
            Trends
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          {/* Surplus card + four stat tiles */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <DashboardHero
                month={month}
                surplus={surplus}
                income={income}
                expenses={expenses}
                current={current}
                balance={{
                  // before the accounts migration, or with no accounts yet, the card invites you to add them
                  state: !accounts.loaded ? 'loading' : accounts.active.length === 0 ? 'none' : 'ready',
                  total: accounts.netWorth,
                  owed: accounts.owed,
                  count: accounts.active.length,
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
              <StatTile
                label="Income"
                value={<CountUp value={income} />}
                icon={ArrowDownLeft}
                keyColor={chartColors.income}
                delta={previous ? change(income, previous.income, previousName, true) : undefined}
              />
              <StatTile
                label="Expenses"
                value={<CountUp value={expenses} />}
                icon={ArrowUpRight}
                keyColor={chartColors.expenses}
                delta={previous ? change(expenses, previous.expenses, previousName, false) : undefined}
                detail={
                  [refunds > 0 && `After ${formatRM(refunds)} of refunds`, transfersOut > 0 && `${formatRM(transfersOut)} of transfers not counted`]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
              />
              <StatTile
                label="Kept from income"
                info="kept"
                className="hidden sm:flex"
                value={rate === null ? '—' : `${rate}%`}
                icon={Percent}
                delta={rate !== null && previousRate !== null ? rateChange(rate, previousRate, previousName, previousIn) : undefined}
                detail={rate === null ? 'Add income to see it' : undefined}
              />
              <StatTile
                label="In savings goals"
                value={progressComplete ? <CountUp value={goalsSaved} /> : '—'}
                icon={PiggyBank}
                detail={
                  !progressComplete
                    ? 'Couldn’t load linked transfers'
                    : goals.length
                      ? `Across ${goals.length} goal${goals.length === 1 ? '' : 's'}`
                      : 'No goals yet'
                }
                to="/goals"
                className="hidden sm:block"
              />
            </div>
          </div>

          {/* new accounts: what to set up first; it disappears once everything's done */}
          <GettingStarted />

          {/* this month: what to do next, then where the month is heading (once there's something to go on).
          On desktop the priorities fill the left; the forecast and your accounts stack on the right at
          their own heights. Bills to confirm follow, full width. Phones keep this order top to bottom. */}
          <div className={cn('grid grid-cols-1 gap-6 empty:hidden', thisMonth && 'lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start')}>
            {thisMonth && (
              <PrioritiesCard
                className="lg:col-span-5 lg:row-span-2"
                priorities={buildPriorities({
                  today,
                  income,
                  transactions: counted,
                  recurring: countedRecurring,
                  budgets,
                  categories,
                  goals: progressComplete ? goals : [],
                  due: dueToConfirm(recurring, today).map(({ item, due }) => ({ description: item.description, date: due.date })),
                })}
              />
            )}
            {thisMonth && (
              <ForecastCard
                forecast={forecastMonth(counted, countedRecurring, today)}
                month={month}
                income={income}
                previousExpenses={fullPrevious?.expenses}
                previousName={fullPreviousName}
                className="lg:col-span-7"
              />
            )}
            <DueRecurring categories={categories} className={thisMonth ? 'lg:col-span-12 lg:row-start-3' : undefined} />
            <AccountsSummary className={thisMonth ? 'lg:col-span-7 lg:col-start-6 lg:row-start-2' : undefined} />
          </div>

          {empty ? (
            <Card>
              <EmptyState
                title="Nothing here yet"
                action={
                  <Button asChild>
                    <Link to="/transactions#add">
                      <Plus /> Add a transaction
                    </Link>
                  </Button>
                }
              >
                No transactions in {monthName}. Add one and your charts will fill in here.
              </EmptyState>
            </Card>
          ) : (
            <>
              {/* past months: no forecast, so show how each budget ended up */}
              {!showForecast && budgets.length > 0 && (
                <SectionCard title="Budgets" description="Closest to their limit first" icon={Target}>
                  <BudgetSummary budgets={budgets} categories={categories} transactions={counted} pace={monthProgress(month)} />
                </SectionCard>
              )}

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <SectionCard
                  title="Recent transactions"
                  description={monthName}
                  icon={ReceiptText}
                  className="lg:col-span-7"
                  actions={
                    <Button asChild variant="ghost" size="sm" className="font-bold text-primary hover:text-primary">
                      <Link to="/transactions">See all</Link>
                    </Button>
                  }
                >
                  <RecentTransactions transactions={transactions} categories={categories} />
                </SectionCard>
                <SectionCard title="Spending by category" description="Where your money went" icon={ChartBar} tone="orange" className="lg:col-span-5">
                  <CategoryBreakdown transactions={counted} categories={categories} month={month} />
                </SectionCard>
              </div>
            </>
          )}

          {empty && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <SectionCard title="Budgets" description="Closest to their limit first" icon={Target}>
                <BudgetSummary budgets={budgets} categories={categories} transactions={counted} pace={monthProgress(month)} />
              </SectionCard>
              <SectionCard title="Savings goals" description="Unfinished goals first" icon={PiggyBank}>
                {goalsSummary}
              </SectionCard>
            </div>
          )}
        </TabsContent>

        {/* the longer view: six months, each day of this one, and your goals */}
        <TabsContent value="trends" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <SectionCard title="Money in and out" description="Income and expenses, last 6 months" icon={ChartColumn} className="lg:col-span-7">
              <Suspense fallback={chartPlaceholder}>
                <MonthlyTrendChart totals={totals} />
              </Suspense>
            </SectionCard>
            <SectionCard title="Savings goals" description="Unfinished goals first" icon={PiggyBank} className="lg:col-span-5">
              {goalsSummary}
            </SectionCard>
          </div>
          <SectionCard
            title="Daily spending"
            description={`How much you spent each day in ${format(month, 'MMMM')}`}
            icon={CalendarDays}
            tone="orange"
          >
            {empty ? (
              <p className="text-sm text-muted-foreground">No spending recorded in {monthName}.</p>
            ) : (
              <Suspense fallback={chartPlaceholder}>
                <DailySpendingChart transactions={counted} month={month} />
              </Suspense>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// Change vs the previous month, coloured by whether it's good news
function change(current: number, previous: number, previousName: string, upIsGood: boolean): Delta {
  if (previous === 0) return { text: `Nothing in ${previousName}`, direction: 'flat', pct: null }
  const diff = current - previous
  if (Math.abs(diff) < 0.005) return { text: `Same as ${previousName}`, direction: 'flat', pct: 0 }
  return {
    text: `${formatRM(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${previousName}`,
    direction: diff > 0 ? 'up' : 'down',
    pct: (diff / previous) * 100,
    good: diff > 0 === upIsGood,
  }
}

// "Up from 61% in October" (or "for 1–11 Oct"): the old figure is easier to read than a change in
// percentage points
function rateChange(rate: number, previousRate: number, previousName: string, previousIn: string): Delta {
  const diff = rate - previousRate
  if (diff === 0) return { text: `Same as ${previousName}`, direction: 'flat' }
  return {
    text: `${diff > 0 ? 'Up' : 'Down'} from ${previousRate}% ${previousIn}`,
    direction: diff > 0 ? 'up' : 'down',
    good: diff > 0,
  }
}
