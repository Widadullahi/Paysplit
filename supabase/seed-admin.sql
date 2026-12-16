-- Promote an existing user to admin (run in the Supabase SQL editor after they sign up).
update public.profiles set role = 'admin' where email = 'you@example.com';
