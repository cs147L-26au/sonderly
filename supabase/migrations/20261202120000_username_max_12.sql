-- New usernames: at most 12 characters (was 20), so they fit the page title
-- without being cut off ("@amelieogasaw...").
--
-- NOT VALID: the rule only checks new and changed usernames. Accounts made
-- before it (some have up to 20 characters) keep their names; the app
-- shrinks long titles slightly to fit them. The original 3-20 format rule
-- stays in place for everyone.

alter table public.profiles
  add constraint username_max_12 check (char_length(username) <= 12) not valid;
