// Plain-language explanations for the terms Monetra uses, shown behind a small "?" next to them

export const GLOSSARY = {
  surplus: {
    title: 'Monthly surplus',
    text: 'What’s left of this month’s income after this month’s spending. It isn’t the money in your bank: savings and money from earlier months aren’t in it. Transfers to your own accounts don’t count as spending.',
  },
  shortfall: {
    title: 'Monthly shortfall',
    text: 'You’ve spent more this month than you earned this month, so the difference came from savings or money left over from before.',
  },
  kept: {
    title: 'Kept from income',
    text: 'The share of this month’s income you didn’t spend. Keeping RM 1,000 of RM 5,000 is 20%. Many people aim for at least 20%.',
  },
  forecast: {
    title: 'Month-end forecast',
    text: 'A guess at what you’ll have spent by the end of the month if you keep spending the way you have so far, plus recurring bills still to come and anything you’ve already added for a later date. The more of the month that has passed, the more reliable it is.',
  },
  priorities: {
    title: 'Your priorities',
    text: 'Things that need doing this month, most urgent first: budgets that are over, bills to confirm, transactions without a category, and how much you can safely save.',
  },
  safeToSave: {
    title: 'Safe to save',
    text: 'What should be left of this month’s income after your expected spending and bills, rounded down. Moving this to savings shouldn’t leave you short this month.',
  },
  budgetPace: {
    title: 'The line on a budget bar',
    text: 'It marks how far through the month you are. If the coloured bar is past the line, you’re spending faster than the month is going.',
  },
  transfer: {
    title: 'Transfers',
    text: 'Money moving between your own accounts, like into savings or paying a credit card bill whose purchases you already record. It isn’t spending or income, so it’s left out of those totals.',
  },
  refund: {
    title: 'Refunds',
    text: 'Money back on something you bought. It lowers your spending instead of counting as income.',
  },
  totalBalance: {
    title: 'Total balance',
    text: 'All the money in the accounts you’ve added, minus what you owe on credit cards. It stays up to date from the transactions you tag with each account. This month’s income and spending are in the line above it.',
  },
  netWorth: {
    title: 'Net worth',
    text: 'Everything in your accounts minus what you owe on credit cards. It only counts the accounts you’ve added here, from the balances you entered.',
  },
  openingBalance: {
    title: 'Balance today',
    text: 'What the account holds right now (or what you owe, for a credit card). Monetra adds the transactions you tag with this account from this date on, so check it against your bank app now and then.',
  },
} as const

export type GlossaryTerm = keyof typeof GLOSSARY
