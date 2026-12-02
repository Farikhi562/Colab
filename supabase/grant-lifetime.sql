-- Run by a database administrator in the SQL editor. Do not commit a real email.
-- Grants lifetime ORBIT to the confirmed Auth account with this email; it applies
-- to every workspace that account owns.
insert into public.account_entitlements (user_id, plan)
select u.id, 'orbit' from auth.users u
where lower(u.email) = lower('EMAIL_AKUN_DI_SINI') and u.email_confirmed_at is not null
on conflict (user_id) do update set plan = excluded.plan;
