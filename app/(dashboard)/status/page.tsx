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
  const authResult = await requireAuthorized(
    "SERVICES_STATUS_VIEW",
    "services_status_view",
    "service_status"
  );

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title="Access Restricted"
        description="You do not have permission to view External IT Services Status."
      />
    );
  }

  const data = await getServicesStatus();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Status"
        title="IT & Microsoft Cloud Services Status"
        description="Live operational health, active incidents, and upstream check timestamps for Microsoft 365, Azure, Cloudflare, GitHub, Atlassian, and Google Cloud."
        actions={
          <Link
            href="/security/advisories"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <ShieldAlertIcon className="size-4" />
            Security Advisories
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
