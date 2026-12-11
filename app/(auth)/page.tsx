import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/features/auth/components/login-form";
import { ProtectedFooter } from "@/components/layout/protected-footer";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  getCachedSession,
  getCachedUserGroups,
  getDefaultLandingRoute,
} from "@/features/auth/functions/auth-ldap-helper";

async function SessionRedirectCheck() {
  const session = await getCachedSession();
  if (session?.user?.id) {
    const groups = (await getCachedUserGroups(session.user.id)) ?? [];
    redirect(getDefaultLandingRoute(groups));
  }
  return null;
}

export default function AuthPage() {
  return (
    <div className="flex min-h-svh w-full flex-col bg-background">
      <div className="flex items-center justify-end gap-2 px-4 pt-4 md:px-8">
        <LanguageToggle variant="ghost" />
        <ThemeToggle />
      </div>
      <main className="flex flex-1 w-full items-center justify-center p-4 md:p-10">
        <div className="w-full max-w-sm">
          <Suspense fallback={<LoginForm />}>
            <SessionRedirectCheck />
            <LoginForm />
          </Suspense>
        </div>
      </main>
      <ProtectedFooter />
    </div>
  );
}
