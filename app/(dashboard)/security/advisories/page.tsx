import { Suspense } from "react";
import Link from "next/link";
import { ActivityIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { AdvisoriesPanel } from "@/features/security-advisories/components/advisories-panel";
import { getSecurityAdvisories } from "@/features/security-advisories/queries/advisories-queries";

function AdvisoriesPageSkeleton() {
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
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

async function SecurityAdvisoriesContent() {
  const authResult = await requireAuthorized(
    "SECURITY_ADVISORIES_VIEW",
    "security_advisories_view",
    "security_advisories"
  );

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title="Access Restricted"
        description="You do not have permission to view Security Advisories."
      />
    );
  }

  const data = await getSecurityAdvisories();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Status"
        title="Security Threat & Updates Panel"
        description="Consolidated Ubuntu Security Notices (USN), CISA Known Exploited Vulnerabilities (KEV), and NIST NVD CVE advisories."
        actions={
          <Link
            href="/status"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <ActivityIcon className="size-4" />
            Services Status
          </Link>
        }
      />
      <AdvisoriesPanel data={data} />
    </div>
  );
}

export default function SecurityAdvisoriesPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<AdvisoriesPageSkeleton />}>
        <SecurityAdvisoriesContent />
      </Suspense>
    </div>
  );
}
