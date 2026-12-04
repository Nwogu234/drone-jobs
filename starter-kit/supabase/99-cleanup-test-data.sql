-- =============================================================================
-- 99 Clean up outside testers' data (names starting "TEST QA").
-- Step 1 only LISTS what would be deleted. Read it first.
-- Step 2 deletes. Run it only when the test run is finished and reported.
-- Add a line for every new table that holds test data.
-- =============================================================================

-- Step 1: look (changes nothing)
select 'accounts' as table_name, id::text, name, email, created_at
from public.accounts
where upper(btrim(name)) like 'TEST QA%' or is_test
order by created_at desc;

-- Step 2: delete. Remove the two dashes at the start of each line below, then Run.
-- begin;
-- delete from public.credit_ledger where account_id in (select id from public.accounts where upper(btrim(name)) like 'TEST QA%' or is_test);
-- delete from public.accounts where upper(btrim(name)) like 'TEST QA%' or is_test;
-- commit;
