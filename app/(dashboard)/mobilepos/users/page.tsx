import { Suspense } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileBadge,
  Users as UsersIcon,
} from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar, ChartDonut } from "@/components/charts/charts";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import {
  FadeIn,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCachedSession,
  getCachedUserGroups,
  hasGroupsPermission,
} from "@/features/auth/functions/auth-ldap-helper";
import UsersTable from "@/features/pos-users/components/pos-users-table";
import { allUsersData } from "@/features/pos-users/queries/valkire-user-queries";

async function UsersDashboard() {
  const session = await getCachedSession();
  const groups = session?.user?.id
    ? ((await getCachedUserGroups(session.user.id)) ?? [])
    : [];

  const canView = hasGroupsPermission("MOBILE_POS_USERS_VIEW", groups);
  if (!canView) {
    return (
      <UnauthorizedState
        title="Access Restricted — POS Operators"
        description="Your Active Directory account does not have permission to view or manage MobilePOS operators."
      />
    );
  }

  const canCreate = hasGroupsPermission("MOBILE_POS_USERS_CREATE", groups);
  const canEdit = hasGroupsPermission("MOBILE_POS_USERS_EDIT", groups);

  const allUsers = await allUsersData();
  const totalOperators = allUsers.length;
  const withVatCount = allUsers.filter((u) =>
    Boolean(u.VAT && String(u.VAT).trim().length > 0)
  ).length;
  const missingVatCount = Math.max(0, totalOperators - withVatCount);
  const completeProfiles = allUsers.filter(
    (u) =>
      Boolean(u.FirstName && String(u.FirstName).trim()) &&
      Boolean(u.LastName && String(u.LastName).trim()) &&
      Boolean(u.Username && String(u.Username).trim()) &&
      Boolean(u.VAT && String(u.VAT).trim())
  ).length;

  const vatCoveragePct =
    totalOperators > 0 ? Math.round((withVatCount / totalOperators) * 100) : 0;

  const operatorBreakdownData = [
    { metric: "Total Operators", count: totalOperators },
    { metric: "VAT Configured", count: withVatCount },
    { metric: "Complete Profile", count: completeProfiles },
    { metric: "Missing VAT", count: missingVatCount },
  ];

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          eyebrow="Mobile POS"
          title="POS Operators & Drivers"
          description="Manage registered Valkire MobilePOS operators, fiscal tax numbers (VAT), and login accounts."
          actions={
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/mobilepos" />}
            >
              <ArrowLeft className="size-4" />
              <span>POS Overview</span>
            </Button>
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            title="Total Operators"
            value={totalOperators}
            description="All registered MobilePOS operators"
            icon={<UsersIcon />}
            tone="brand"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="VAT Configured"
            value={withVatCount}
            description={`Fiscal tax ID ready (${vatCoveragePct}%)`}
            icon={<FileBadge />}
            tone="success"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="Complete Profiles"
            value={completeProfiles}
            description="Name, username & fiscal VAT present"
            icon={<CheckCircle2 />}
            tone="default"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="Missing Fiscal VAT"
            value={missingVatCount}
            description="Operators requiring tax ID update"
            icon={<AlertCircle />}
            tone={missingVatCount > 0 ? "warning" : "default"}
          />
        </StaggerItem>
      </Stagger>

      <FadeIn
        delay={0.08}
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <ChartCard
          title="Operator Profile & Fiscal Compliance"
          description="Breakdown of total operators, fiscal VAT coverage, and complete records"
        >
          <ChartBar
            height={220}
            data={operatorBreakdownData}
            categoryKey="metric"
            series={[
              {
                key: "count",
                label: "Operators",
                color: "var(--chart-1)",
              },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Fiscal VAT Coverage Ratio"
          description="Operators with valid fiscal VAT number vs pending tax ID"
        >
          <ChartDonut
            height={220}
            centerLabel="operators"
            data={[
              {
                label: "VAT Configured",
                value: withVatCount,
                color: "var(--chart-2)",
              },
              {
                label: "Missing VAT",
                value: missingVatCount,
                color: "var(--chart-4)",
              },
            ]}
          />
        </ChartCard>
      </FadeIn>

      <div className="space-y-4">
        <UsersTable data={allUsers} canCreate={canCreate} canEdit={canEdit} />
      </div>
    </div>
  );
}

function UsersDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <KpiGrid>
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </KpiGrid>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

export default function Page() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<UsersDashboardSkeleton />}>
        <UsersDashboard />
      </Suspense>
    </div>
  );
}
