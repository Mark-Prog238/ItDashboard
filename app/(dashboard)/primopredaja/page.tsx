import { Suspense } from "react";
import {
  getCachedSession,
  hasPagePermission,
} from "@/features/auth/functions/auth-ldap-helper";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import { Skeleton } from "@/components/ui/skeleton";
import PrimopredajaCard from "@/features/popis-opreme/components/primopredaja-card";

async function PrimoPredajaPage() {
  const [authorized, session] = await Promise.all([
    hasPagePermission("PRIMOPREDAJA_VIEW"),
    getCachedSession(),
  ]);

  if (!authorized) {
    return <UnauthorizedState />;
  }

  return (
    <PrimopredajaCard defaultIssuer={session?.user?.name ?? undefined} />
  );
}

function PrimopredajaSkeleton() {
  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="space-y-2 pb-4 border-b">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

export default function Page() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<PrimopredajaSkeleton />}>
        <PrimoPredajaPage />
      </Suspense>
    </div>
  );
}
