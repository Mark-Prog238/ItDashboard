"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CpuIcon,
  HardDriveIcon,
  MonitorIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ServerIcon,
} from "lucide-react";
import { cn } from "cn";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import {
  EASE_OUT,
  FadeIn,
  MotionProvider,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  HypervHost,
  HypervHostStatus,
  HypervInventoryData,
  HypervVm,
  HypervVmStatus,
} from "../types";
import { HypervCharts } from "./hyperv-charts";
import { HypervHostDialog } from "./hyperv-host-dialog";
import { HypervVmDialog } from "./hyperv-vm-dialog";

const HOST_STATUS_BADGES: Record<HypervHostStatus, string> = {
  online:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30",
  offline: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
  maintenance:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30",
  decommissioned: "bg-muted text-muted-foreground ring-1 ring-foreground/15",
};

const VM_STATUS_BADGES: Record<HypervVmStatus, string> = {
  running:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30",
  stopped: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
  paused:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30",
  maintenance:
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/30",
  decommissioned: "bg-muted text-muted-foreground ring-1 ring-foreground/15",
};

function matchesHostQuery(host: HypervHost, needle: string): boolean {
  if (!needle) return true;
  return (
    host.hostname.toLowerCase().includes(needle) ||
    (host.ip_address ?? "").toLowerCase().includes(needle) ||
    (host.cluster_name ?? "").toLowerCase().includes(needle) ||
    (host.location ?? "").toLowerCase().includes(needle) ||
    (host.os_version ?? "").toLowerCase().includes(needle) ||
    (host.role ?? "").toLowerCase().includes(needle) ||
    host.status.toLowerCase().includes(needle) ||
    (host.notes ?? "").toLowerCase().includes(needle)
  );
}

function matchesVmQuery(vm: HypervVm, needle: string): boolean {
  if (!needle) return true;
  return (
    vm.vm_name.toLowerCase().includes(needle) ||
    vm.host_hostname.toLowerCase().includes(needle) ||
    (vm.ip_address ?? "").toLowerCase().includes(needle) ||
    (vm.host_ip_address ?? "").toLowerCase().includes(needle) ||
    (vm.os ?? "").toLowerCase().includes(needle) ||
    (vm.role ?? "").toLowerCase().includes(needle) ||
    vm.status.toLowerCase().includes(needle) ||
    (vm.notes ?? "").toLowerCase().includes(needle) ||
    `${vm.vcpu} vcpu`.includes(needle) ||
    `${vm.ram_gb} gb`.includes(needle)
  );
}

export interface HypervInventoryViewProps {
  data: HypervInventoryData;
  canCreate: boolean;
  canEdit: boolean;
}

export function HypervInventoryView({
  data,
  canCreate,
  canEdit,
}: HypervInventoryViewProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [hostFilter, setHostFilter] = React.useState<string>("all");

  const [hostDialogOpen, setHostDialogOpen] = React.useState(false);
  const [selectedHost, setSelectedHost] = React.useState<HypervHost | null>(
    null
  );

  const [vmDialogOpen, setVmDialogOpen] = React.useState(false);
  const [selectedVm, setSelectedVm] = React.useState<HypervVm | null>(null);
  const [defaultVmHostId, setDefaultVmHostId] = React.useState<number | null>(
    null
  );

  const needle = searchQuery.trim().toLowerCase();

  const filteredVms = React.useMemo(() => {
    return data.vms.filter((vm) => {
      if (hostFilter !== "all" && String(vm.host_id) !== hostFilter) {
        return false;
      }
      if (statusFilter !== "all" && vm.status !== statusFilter) {
        return false;
      }
      return matchesVmQuery(vm, needle);
    });
  }, [data.vms, hostFilter, statusFilter, needle]);

  const filteredHosts = React.useMemo(() => {
    return data.hosts.filter((host) => {
      if (hostFilter !== "all" && String(host.id) !== hostFilter) {
        return false;
      }
      if (!needle) return true;
      const directMatch = matchesHostQuery(host, needle);
      const childVmMatch = data.vms.some(
        (vm) => vm.host_id === host.id && matchesVmQuery(vm, needle)
      );
      return directMatch || childVmMatch;
    });
  }, [data.hosts, data.vms, hostFilter, needle]);

  const openAddHost = () => {
    setSelectedHost(null);
    setHostDialogOpen(true);
  };

  const openEditHost = (host: HypervHost) => {
    setSelectedHost(host);
    setHostDialogOpen(true);
  };

  const openAddVm = (forHostId?: number) => {
    setSelectedVm(null);
    setDefaultVmHostId(forHostId ?? null);
    setVmDialogOpen(true);
  };

  const openEditVm = (vm: HypervVm) => {
    setSelectedVm(vm);
    setDefaultVmHostId(vm.host_id);
    setVmDialogOpen(true);
  };

  return (
    <MotionProvider>
      <div className="space-y-6">
        <Stagger>
          <KpiGrid>
            <StaggerItem>
              <KpiCard
                title="Hyper-V Hosts"
                value={data.summary.totalHosts}
                description={`${data.summary.onlineHosts} online · ${data.summary.maintenanceHosts} maintenance`}
                icon={<ServerIcon />}
                tone="brand"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Virtual Machines"
                value={data.summary.totalVms}
                description={`${data.summary.runningVms} running · ${data.summary.stoppedVms} stopped`}
                icon={<MonitorIcon />}
                tone={data.summary.runningVms > 0 ? "success" : "default"}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Allocated vCPUs"
                value={data.summary.allocatedVcpu}
                description={`${data.summary.hostPhysicalCores} physical host cores`}
                icon={<CpuIcon />}
                tone="default"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Allocated RAM"
                value={`${data.summary.allocatedRamGb} GB`}
                description={`${data.summary.hostPhysicalRamGb} GB physical host RAM`}
                icon={<HardDriveIcon />}
                tone="default"
              />
            </StaggerItem>
          </KpiGrid>
        </Stagger>

        <FadeIn delay={0.05}>
          <HypervCharts
            hosts={data.hosts}
            vms={data.vms}
            summary={data.summary}
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Unified search across VM name, host name, IP address, OS, role, status, or notes..."
                  aria-label="Search Hyper-V hosts and virtual machines"
                  className="pl-8"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={hostFilter}
                  onValueChange={(val) => setHostFilter(val ?? "all")}
                >
                  <SelectTrigger aria-label="Filter by host" className="w-44">
                    <SelectValue>
                      {hostFilter === "all"
                        ? "All Hyper-V Hosts"
                        : data.hosts.find((h) => String(h.id) === hostFilter)
                            ?.hostname ?? "Selected Host"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Hyper-V Hosts</SelectItem>
                    {data.hosts.map((h) => (
                      <SelectItem key={h.id} value={String(h.id)}>
                        {h.hostname}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(val) => setStatusFilter(val ?? "all")}
                >
                  <SelectTrigger
                    aria-label="Filter by VM status"
                    className="w-40"
                  >
                    <SelectValue>
                      {statusFilter === "all"
                        ? "All VM States"
                        : statusFilter.charAt(0).toUpperCase() +
                          statusFilter.slice(1)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All VM States</SelectItem>
                    <SelectItem value="running">Running</SelectItem>
                    <SelectItem value="stopped">Stopped</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="decommissioned">
                      Decommissioned
                    </SelectItem>
                  </SelectContent>
                </Select>

                {canCreate ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={openAddHost}
                    >
                      <PlusIcon className="size-4" />
                      Add Host
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      disabled={data.hosts.length === 0}
                      onClick={() => openAddVm()}
                    >
                      <PlusIcon className="size-4" />
                      Add VM
                    </Button>
                  </>
                ) : null}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  Hyper-V Physical Hosts ({filteredHosts.length})
                </h2>
              </div>

              {filteredHosts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center">
                  <p className="text-sm font-medium">
                    {data.hosts.length === 0
                      ? "No Hyper-V hosts registered in inventory yet."
                      : "No Hyper-V hosts match the current search filter."}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {canCreate && data.hosts.length === 0
                      ? "Click 'Add Host' to register your first physical Hyper-V hypervisor server."
                      : "Adjust your search query or host filter above."}
                  </p>
                  {canCreate && data.hosts.length === 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={openAddHost}
                      className="mt-1"
                    >
                      <PlusIcon className="size-3.5" />
                      Add First Hyper-V Host
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <AnimatePresence initial={false}>
                    {filteredHosts.map((host) => {
                      const hostVms = data.vms.filter(
                        (v) => v.host_id === host.id
                      );
                      const hostVcpu = hostVms.reduce(
                        (s, v) => s + (v.vcpu || 0),
                        0
                      );
                      const hostRam = Number(
                        hostVms
                          .reduce((s, v) => s + (v.ram_gb || 0), 0)
                          .toFixed(1)
                      );

                      return (
                        <motion.div
                          key={host.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3.5"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <ServerIcon className="size-4 shrink-0 text-primary" />
                                  <h3 className="truncate text-sm font-semibold">
                                    {host.hostname}
                                  </h3>
                                </div>
                                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                                  {host.ip_address ?? "No IP assigned"}
                                  {host.cluster_name
                                    ? ` · ${host.cluster_name}`
                                    : ""}
                                </p>
                              </div>

                              <span
                                className={cn(
                                  "inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize",
                                  HOST_STATUS_BADGES[host.status]
                                )}
                              >
                                {host.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2 text-xs tabular-nums">
                              <div>
                                <span className="block text-[11px] text-muted-foreground">
                                  VMs
                                </span>
                                <span className="font-semibold">
                                  {hostVms.length}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[11px] text-muted-foreground">
                                  vCPU / Cores
                                </span>
                                <span className="font-semibold">
                                  {hostVcpu} / {host.cpu_cores ?? "—"}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[11px] text-muted-foreground">
                                  RAM (GB)
                                </span>
                                <span className="font-semibold">
                                  {hostRam} / {host.ram_gb ?? "—"}
                                </span>
                              </div>
                            </div>

                            {host.os_version || host.location || host.role ? (
                              <p className="truncate text-xs text-muted-foreground">
                                {[host.role, host.location, host.os_version]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}

                            {host.notes ? (
                              <p className="line-clamp-2 text-xs text-muted-foreground">
                                {host.notes}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center justify-end gap-1.5 border-t pt-2">
                            {canCreate ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => openAddVm(host.id)}
                              >
                                <PlusIcon className="size-3" />
                                Add VM
                              </Button>
                            ) : null}
                            {canEdit ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openEditHost(host)}
                                aria-label={`Edit host ${host.hostname}`}
                              >
                                <PencilIcon className="size-3" />
                                Edit Host
                              </Button>
                            ) : null}
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  Virtual Machines ({filteredVms.length})
                </h2>
              </div>

              {filteredVms.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-10 text-center">
                  <p className="text-sm font-medium">
                    {data.vms.length === 0
                      ? "No virtual machines registered yet."
                      : "No virtual machines match the current search and status filters."}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {data.hosts.length > 0 && canCreate
                      ? "Use 'Add VM' to register virtual machines on your Hyper-V hosts."
                      : "Try clearing the search query or selecting All VM States."}
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>VM Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Parent Host</TableHead>
                      <TableHead>IP Address</TableHead>
                      <TableHead>Guest OS & Role</TableHead>
                      <TableHead className="text-right">Specs</TableHead>
                      <TableHead>Notes</TableHead>
                      {canEdit ? (
                        <TableHead className="text-right">Actions</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredVms.map((vm) => (
                      <TableRow key={vm.id}>
                        <TableCell className="font-medium">
                          {vm.vm_name}
                          {vm.generation ? (
                            <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                              Gen {vm.generation}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize",
                              VM_STATUS_BADGES[vm.status]
                            )}
                          >
                            {vm.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs">
                            <span className="font-medium text-foreground">
                              {vm.host_hostname}
                            </span>
                            {vm.host_ip_address ? (
                              <span className="block font-mono text-muted-foreground tabular-nums">
                                {vm.host_ip_address}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {vm.ip_address ?? "—"}
                        </TableCell>
                        <TableCell>
                          <div className="max-w-56 truncate text-xs">
                            <span className="text-foreground">
                              {vm.os ?? "—"}
                            </span>
                            {vm.role ? (
                              <span className="block text-muted-foreground">
                                {vm.role}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {vm.vcpu} vCPU · {vm.ram_gb} GB RAM
                          {vm.disk_gb ? ` · ${vm.disk_gb} GB` : ""}
                        </TableCell>
                        <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                          {vm.notes ?? "—"}
                        </TableCell>
                        {canEdit ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => openEditVm(vm)}
                              aria-label={`Edit virtual machine ${vm.vm_name}`}
                            >
                              <PencilIcon className="size-3.5" />
                              Edit
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </FadeIn>

        <HypervHostDialog
          key={selectedHost ? `edit-host-${selectedHost.id}` : "create-host"}
          open={hostDialogOpen}
          onOpenChange={setHostDialogOpen}
          host={selectedHost}
          canEdit={canEdit}
        />

        <HypervVmDialog
          key={
            selectedVm
              ? `edit-vm-${selectedVm.id}`
              : `create-vm-${defaultVmHostId ?? "any"}`
          }
          open={vmDialogOpen}
          onOpenChange={setVmDialogOpen}
          vm={selectedVm}
          hosts={data.hosts}
          defaultHostId={defaultVmHostId}
          canEdit={canEdit}
        />
      </div>
    </MotionProvider>
  );
}
