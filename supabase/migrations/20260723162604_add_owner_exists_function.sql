/*
# owner_exists() function

Allows the login page to check if an owner already exists (to disable public
signup after the first owner is registered). Callable by anon + authenticated.
*/

CREATE OR REPLACE FUNCTION public.owner_exists()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles WHERE role = 'owner' LIMIT 1
  );
$$;

GRANT EXECUTE ON FUNCTION public.owner_exists() TO anon, authenticated;
