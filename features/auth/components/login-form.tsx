"use client";

import { useState, type ComponentProps, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ShieldCheckIcon, LockKeyholeIcon } from "lucide-react";
import { cn } from "cn";
import { BrandLogo } from "@/components/layout/brand-logo";
import { EASE_OUT } from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTranslations } from "@/lib/i18n/client";

export function LoginForm({ className, ...props }: ComponentProps<"div">) {
  const t = useTranslations();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const trimmedUsername = username.trim();

    try {
      const response = await fetch("/api/auth/sign-in/ldap", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username: trimmedUsername, password }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
      };

      if (!response.ok) {
        setError(data.message || t("auth.invalidCredentials"));
        setPassword("");
        setLoading(false);
        return;
      }

      router.replace("/dashboard");
    } catch {
      setError(t("auth.serverConnectionError"));
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      className={cn("flex flex-col gap-6", className)}
    >
      <div {...props}>
        <Card className="overflow-hidden border-border/80 shadow-xs">
          <div className="h-1 w-full bg-primary" aria-hidden="true" />
          <CardHeader className="space-y-3 pb-2">
            <div className="flex items-center justify-between gap-2">
              <BrandLogo subtitle={t("auth.portalSubtitle")} />
              <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <ShieldCheckIcon className="size-3 text-primary" />
                AD / LDAPS
              </span>
            </div>
            <div className="space-y-1 pt-1">
              <CardTitle className="text-lg font-semibold tracking-tight">
                {t("auth.title")}
              </CardTitle>
              <CardDescription>{t("auth.description")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit}>
              <FieldGroup>
                <AnimatePresence initial={false}>
                  {error ? (
                    <motion.div
                      key="login-error"
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="rounded-md border border-destructive/25 bg-destructive/10 p-3 text-center text-sm font-medium text-destructive"
                    >
                      {error}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                <Field>
                  <FieldLabel htmlFor="username">
                    {t("auth.usernameLabel")}
                  </FieldLabel>
                  <Input
                    id="username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t("auth.usernamePlaceholder")}
                    autoComplete="username"
                    maxLength={256}
                    required
                    disabled={loading}
                  />
                </Field>
                <Field>
                  <div className="flex items-center">
                    <FieldLabel htmlFor="password">
                      {t("auth.passwordLabel")}
                    </FieldLabel>
                  </div>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("auth.passwordPlaceholder")}
                    autoComplete="current-password"
                    maxLength={256}
                    required
                    disabled={loading}
                  />
                </Field>
                <Field>
                  <Button
                    type="submit"
                    className="w-full gap-1.5"
                    disabled={loading}
                  >
                    <LockKeyholeIcon className="size-3.5" />
                    {loading ? t("auth.submitPending") : t("auth.submitIdle")}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
