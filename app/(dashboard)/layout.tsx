import { Suspense } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppSidebarLoader } from "@/components/layout/app-sidebar-loader";
import { ProtectedFooter } from "@/components/layout/protected-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Toaster } from "@/components/ui/toast";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <Suspense fallback={<AppSidebar />}>
        <AppSidebarLoader />
      </Suspense>
      <SidebarInset className="flex min-h-svh min-w-0 flex-1 flex-col">
        <SiteHeader />
        <div className="flex flex-1 flex-col min-w-0">{children}</div>
        <ProtectedFooter />
        <Toaster />
      </SidebarInset>
    </SidebarProvider>
  );
}
