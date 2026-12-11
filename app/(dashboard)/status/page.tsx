import { Suspense } from "react";
import Link from "next/link";
import { ShieldAlertIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { ServiceStatusPanel } from "@/features/service-status/components/service-status-panel";
import { getServicesStatus } from "@/features/service-status/queries/status-queries";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

function StatusPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
      </div>
    </div>
  );
}

async function ServicesStatusContent() {
  const [authResult, locale] = await Promise.all([
    requireAuthorized(
      "SERVICES_STATUS_VIEW",
      "services_status_view",
      "service_status"
    ),
    getServerLocale(),
  ]);
  const t = createTranslator(locale);

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title={t("common.accessRestricted")}
        description={t("common.accessRestrictedDescription")}
      />
    );
  }

  const data = await getServicesStatus();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("status.eyebrow")}
        title={t("status.pageTitle")}
        description={t("status.pageDesc")}
        actions={
          <Link
            href="/security/advisories"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <ShieldAlertIcon className="size-4" />
            {t("nav.items.security-advisories")}
          </Link>
        }
      />
      <ServiceStatusPanel data={data} />
    </div>
  );
}

export default function ServicesStatusPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<StatusPageSkeleton />}>
        <ServicesStatusContent />
      </Suspense>
    </div>
  );
}
