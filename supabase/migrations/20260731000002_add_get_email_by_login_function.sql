/*
# get_email_by_login() function

Allows the login page to resolve a user's auth email from their login name.
The client cannot read auth.users directly, so this SECURITY DEFINER function
bridges the gap. Callable by anon + authenticated.
*/

CREATE OR REPLACE FUNCTION public.get_email_by_login(p_login text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.email
  FROM user_profiles up
  JOIN auth.users a ON a.id = up.user_id
  WHERE up.login = p_login
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_email_by_login(text) TO anon, authenticated;
