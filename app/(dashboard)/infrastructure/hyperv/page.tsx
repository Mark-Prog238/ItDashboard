import { Suspense } from "react";
import Link from "next/link";
import { LayoutDashboardIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  hasGroupsPermission,
  requireAuthorized,
} from "@/features/auth/functions/auth-ldap-helper";
import { HypervInventoryView } from "@/features/hyperv/components/hyperv-inventory-view";
import { getHypervInventory } from "@/features/hyperv/queries/hyperv-queries";

function HypervPageSkeleton() {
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

async function HypervInventoryContent() {
  const authResult = await requireAuthorized(
    "HYPERV_VIEW",
    "hyperv_inventory_view",
    "hyperv_inventory"
  );

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title="Access Restricted"
        description="You do not have permission to view Hyper-V Infrastructure Inventory."
      />
    );
  }

  const canCreate = hasGroupsPermission("HYPERV_CREATE", authResult.groups);
  const canEdit = hasGroupsPermission("HYPERV_EDIT", authResult.groups);
  const data = await getHypervInventory();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Infrastructure"
        title="Hyper-V Hosts & Virtual Servers Inventory"
        description="Unified search, resource tracking, and lifecycle management for physical Hyper-V hypervisors and virtual machines."
        actions={
          <Link
            href="/infrastructure"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <LayoutDashboardIcon className="size-4" />
            Infrastructure Overview
          </Link>
        }
      />
      <HypervInventoryView
        data={data}
        canCreate={canCreate}
        canEdit={canEdit}
      />
    </div>
  );
}

export default function HypervInventoryPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<HypervPageSkeleton />}>
        <HypervInventoryContent />
      </Suspense>
    </div>
  );
}
