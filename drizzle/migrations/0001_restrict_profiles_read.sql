DROP POLICY "Signed-in users read profiles" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);