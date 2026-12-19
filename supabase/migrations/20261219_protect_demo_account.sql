-- The demo account's credentials are shown publicly on the login page.
-- Anyone signed in as demo could otherwise call the Auth API to change its
-- password or email and lock everyone else out. Block those changes at the DB.

CREATE OR REPLACE FUNCTION public.protect_demo_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF OLD.email = 'demo@hustlebooks.app' AND (
       NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.email_change IS DISTINCT FROM OLD.email_change
  ) THEN
    RAISE EXCEPTION 'The demo account cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_demo_account ON auth.users;
CREATE TRIGGER protect_demo_account
  BEFORE UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_demo_account();
