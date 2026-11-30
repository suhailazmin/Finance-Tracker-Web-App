-- Transfers and refunds: a category can now count as
--   normal   — spending (expense categories) or income (income categories), as before
--   transfer — money moving between your own accounts (into savings, paying a credit card bill whose
--              purchases you already record): left out of income, spending, budgets and the forecast
--   refund   — money back on a purchase (income categories only): lowers spending instead of adding income
--
-- Run once in the Supabase SQL Editor. Until then the app works as before and counts every category
-- as normal.

alter table categories
  add column if not exists kind text not null default 'normal';

alter table categories drop constraint if exists categories_kind_check;
alter table categories
  add constraint categories_kind_check check (kind in ('normal','transfer','refund') and (kind <> 'refund' or type = 'income'));

-- Recommended categories that aren't plain spending or income, for accounts that already have them
update categories set kind = 'transfer'
  where kind = 'normal' and type = 'expense' and name in ('Savings & Investments', 'Credit Card Payment', 'Own Account Transfer');
update categories set kind = 'transfer'
  where kind = 'normal' and type = 'income' and name = 'Transfer from Savings';
update categories set kind = 'refund'
  where kind = 'normal' and type = 'income' and name = 'Refund';

-- New sign-ups: the recommended list with kinds (src/lib/defaultCategories.ts)
create or replace function public.seed_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into categories (user_id, name, type, color, kind) values
    (new.id, 'Food & Drinks', 'expense', '#dc2626', 'normal'),
    (new.id, 'Transportation', 'expense', '#7c3aed', 'normal'),
    (new.id, 'Housing', 'expense', '#92400e', 'normal'),
    (new.id, 'Shopping', 'expense', '#db2777', 'normal'),
    (new.id, 'Bills & Utilities', 'expense', '#2563eb', 'normal'),
    (new.id, 'Health & Medical', 'expense', '#0891b2', 'normal'),
    (new.id, 'Entertainment', 'expense', '#c026d3', 'normal'),
    (new.id, 'Education', 'expense', '#ca8a04', 'normal'),
    (new.id, 'Family & Personal', 'expense', '#0d9488', 'normal'),
    (new.id, 'Travel', 'expense', '#16a34a', 'normal'),
    (new.id, 'Insurance', 'expense', '#059669', 'normal'),
    (new.id, 'Gifts & Donations', 'expense', '#ea580c', 'normal'),
    (new.id, 'Debt & Loan Payments', 'expense', '#64748b', 'normal'),
    (new.id, 'Savings & Investments', 'expense', '#059669', 'transfer'),
    (new.id, 'Credit Card Payment', 'expense', '#7c3aed', 'transfer'),
    (new.id, 'Own Account Transfer', 'expense', '#0891b2', 'transfer'),
    (new.id, 'Other Expenses', 'expense', '#64748b', 'normal'),
    (new.id, 'Salary', 'income', '#059669', 'normal'),
    (new.id, 'Freelance & Side Income', 'income', '#0d9488', 'normal'),
    (new.id, 'Business Income', 'income', '#2563eb', 'normal'),
    (new.id, 'Bonus & Rewards', 'income', '#ca8a04', 'normal'),
    (new.id, 'Investment Returns', 'income', '#16a34a', 'normal'),
    (new.id, 'Allowance', 'income', '#7c3aed', 'normal'),
    (new.id, 'Refund', 'income', '#db2777', 'refund'),
    (new.id, 'Transfer from Savings', 'income', '#0891b2', 'transfer'),
    (new.id, 'Other Income', 'income', '#64748b', 'normal');

  insert into category_rules (user_id, keyword, category_id, priority)
  select new.id, r.keyword, c.id, r.priority
  from (values
    ('GRABFOOD', 'Food & Drinks', 'expense', 10), ('FOODPANDA', 'Food & Drinks', 'expense', 0), ('SHOPEEFOOD', 'Food & Drinks', 'expense', 0),
    ('MCDONALD', 'Food & Drinks', 'expense', 0), ('KFC', 'Food & Drinks', 'expense', 0), ('MAMAK', 'Food & Drinks', 'expense', 0),
    ('TEALIVE', 'Food & Drinks', 'expense', 0), ('STARBUCKS', 'Food & Drinks', 'expense', 0), ('ZUS COFFEE', 'Food & Drinks', 'expense', 0),
    ('JAYA GROCER', 'Food & Drinks', 'expense', 0), ('VILLAGE GROCER', 'Food & Drinks', 'expense', 0), ('LOTUS', 'Food & Drinks', 'expense', 0),
    ('MYDIN', 'Food & Drinks', 'expense', 0), ('AEON', 'Food & Drinks', 'expense', 0), ('99 SPEEDMART', 'Food & Drinks', 'expense', 0),
    ('NSK', 'Food & Drinks', 'expense', 0), ('GIANT', 'Food & Drinks', 'expense', 0), ('GRAB', 'Transportation', 'expense', 1),
    ('PETRONAS', 'Transportation', 'expense', 0), ('SHELL', 'Transportation', 'expense', 0), ('PETRON', 'Transportation', 'expense', 0),
    ('BHP', 'Transportation', 'expense', 0), ('CALTEX', 'Transportation', 'expense', 0), ('RAPID KL', 'Transportation', 'expense', 0),
    ('MRT', 'Transportation', 'expense', 0), ('LRT', 'Transportation', 'expense', 0), ('PLUS', 'Transportation', 'expense', 0),
    ('SMARTTAG', 'Transportation', 'expense', 0), ('PARKING', 'Transportation', 'expense', 0), ('RENT', 'Housing', 'expense', 0),
    ('SEWA', 'Housing', 'expense', 0), ('SHOPEE', 'Shopping', 'expense', 0), ('LAZADA', 'Shopping', 'expense', 0),
    ('UNIQLO', 'Shopping', 'expense', 0), ('TNB', 'Bills & Utilities', 'expense', 0), ('AIR SELANGOR', 'Bills & Utilities', 'expense', 0),
    ('UNIFI', 'Bills & Utilities', 'expense', 0), ('MAXIS', 'Bills & Utilities', 'expense', 0), ('CELCOM', 'Bills & Utilities', 'expense', 0),
    ('DIGI', 'Bills & Utilities', 'expense', 0), ('U MOBILE', 'Bills & Utilities', 'expense', 0), ('ASTRO', 'Bills & Utilities', 'expense', 0),
    ('IWK', 'Bills & Utilities', 'expense', 0), ('GUARDIAN', 'Health & Medical', 'expense', 0), ('WATSONS', 'Health & Medical', 'expense', 0),
    ('CARING PHARMACY', 'Health & Medical', 'expense', 0), ('KLINIK', 'Health & Medical', 'expense', 0), ('CLINIC', 'Health & Medical', 'expense', 0),
    ('HOSPITAL', 'Health & Medical', 'expense', 0), ('NETFLIX', 'Entertainment', 'expense', 0), ('SPOTIFY', 'Entertainment', 'expense', 0),
    ('DISNEY', 'Entertainment', 'expense', 0), ('GSC', 'Entertainment', 'expense', 0), ('TGV', 'Entertainment', 'expense', 0),
    ('STEAM', 'Entertainment', 'expense', 0), ('UDEMY', 'Education', 'expense', 0), ('COURSERA', 'Education', 'expense', 0),
    ('MPH', 'Education', 'expense', 0), ('TUITION', 'Education', 'expense', 0), ('BARBER', 'Family & Personal', 'expense', 0),
    ('SALON', 'Family & Personal', 'expense', 0), ('AIRASIA', 'Travel', 'expense', 0), ('AGODA', 'Travel', 'expense', 0),
    ('BOOKING.COM', 'Travel', 'expense', 0), ('MALAYSIA AIRLINES', 'Travel', 'expense', 0), ('KLOOK', 'Travel', 'expense', 0),
    ('HOTEL', 'Travel', 'expense', 0), ('PRUDENTIAL', 'Insurance', 'expense', 0), ('AIA', 'Insurance', 'expense', 0),
    ('GREAT EASTERN', 'Insurance', 'expense', 0), ('ALLIANZ', 'Insurance', 'expense', 0), ('ETIQA', 'Insurance', 'expense', 0),
    ('TAKAFUL', 'Insurance', 'expense', 0), ('ZAKAT', 'Gifts & Donations', 'expense', 0), ('DERMA', 'Gifts & Donations', 'expense', 0),
    ('PTPTN', 'Debt & Loan Payments', 'expense', 0), ('AEON CREDIT', 'Debt & Loan Payments', 'expense', 10), ('LOAN', 'Debt & Loan Payments', 'expense', 0),
    ('ASB', 'Savings & Investments', 'expense', 0), ('TABUNG HAJI', 'Savings & Investments', 'expense', 0), ('STASHAWAY', 'Savings & Investments', 'expense', 0),
    ('CREDIT CARD', 'Credit Card Payment', 'expense', 0), ('CARD PAYMENT', 'Credit Card Payment', 'expense', 0), ('CC PAYMENT', 'Credit Card Payment', 'expense', 0),
    ('OWN ACCOUNT', 'Own Account Transfer', 'expense', 0), ('OWN ACC', 'Own Account Transfer', 'expense', 0), ('SALARY', 'Salary', 'income', 0),
    ('GAJI', 'Salary', 'income', 0), ('FREELANCE', 'Freelance & Side Income', 'income', 0), ('BONUS', 'Bonus & Rewards', 'income', 0),
    ('CASHBACK', 'Bonus & Rewards', 'income', 0), ('DIVIDEND', 'Investment Returns', 'income', 0), ('HIBAH', 'Investment Returns', 'income', 0),
    ('ALLOWANCE', 'Allowance', 'income', 0), ('ELAUN', 'Allowance', 'income', 0), ('REFUND', 'Refund', 'income', 0)
  ) as r(keyword, category, type, priority)
  join categories c on c.user_id = new.id and c.name = r.category and c.type = r.type;

  return new;
end;
$$;
