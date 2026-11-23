"use client";

import * as React from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  createHypervHostAction,
  deleteHypervHostAction,
  updateHypervHostAction,
} from "../actions/hyperv-actions";
import {
  HYPERV_HOST_STATUSES,
  type HypervHost,
  type HypervHostStatus,
} from "../types";

const HOST_STATUS_LABELS: Record<HypervHostStatus, string> = {
  online: "Online",
  offline: "Offline",
  maintenance: "Maintenance",
  decommissioned: "Decommissioned",
};

export interface HypervHostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  host: HypervHost | null;
  canEdit: boolean;
}

export function HypervHostDialog({
  open,
  onOpenChange,
  host,
  canEdit,
}: HypervHostDialogProps) {
  const isEditing = host !== null;

  const [hostname, setHostname] = React.useState(host?.hostname ?? "");
  const [ipAddress, setIpAddress] = React.useState(host?.ip_address ?? "");
  const [clusterName, setClusterName] = React.useState(
    host?.cluster_name ?? ""
  );
  const [location, setLocation] = React.useState(host?.location ?? "");
  const [osVersion, setOsVersion] = React.useState(host?.os_version ?? "");
  const [role, setRole] = React.useState(host?.role ?? "");
  const [cpuCores, setCpuCores] = React.useState(
    host?.cpu_cores !== null && host?.cpu_cores !== undefined
      ? String(host.cpu_cores)
      : ""
  );
  const [ramGb, setRamGb] = React.useState(
    host?.ram_gb !== null && host?.ram_gb !== undefined
      ? String(host.ram_gb)
      : ""
  );
  const [storageTb, setStorageTb] = React.useState(
    host?.storage_tb !== null && host?.storage_tb !== undefined
      ? String(host.storage_tb)
      : ""
  );
  const [status, setStatus] = React.useState<HypervHostStatus>(
    host?.status ?? "online"
  );
  const [notes, setNotes] = React.useState(host?.notes ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedCores = cpuCores.trim() ? Number(cpuCores.trim()) : null;
    const parsedRam = ramGb.trim() ? Number(ramGb.trim()) : null;
    const parsedStorage = storageTb.trim() ? Number(storageTb.trim()) : null;

    if (parsedCores !== null && (!Number.isInteger(parsedCores) || parsedCores < 1)) {
      setErrorMsg("CPU cores must be a positive whole number.");
      return;
    }
    if (parsedRam !== null && (!Number.isInteger(parsedRam) || parsedRam < 1)) {
      setErrorMsg("RAM (GB) must be a positive whole number.");
      return;
    }
    if (parsedStorage !== null && (!Number.isFinite(parsedStorage) || parsedStorage < 0)) {
      setErrorMsg("Storage (TB) must be a valid non-negative number.");
      return;
    }

    startTransition(async () => {
      const payload = {
        hostname: hostname.trim(),
        ip_address: ipAddress.trim() || null,
        cluster_name: clusterName.trim() || null,
        location: location.trim() || null,
        os_version: osVersion.trim() || null,
        role: role.trim() || null,
        cpu_cores: parsedCores,
        ram_gb: parsedRam,
        storage_tb: parsedStorage,
        status,
        notes: notes.trim() || null,
      };

      const res =
        isEditing && host
          ? await updateHypervHostAction({ ...payload, id: host.id })
          : await createHypervHostAction(payload);

      if (!res.ok) {
        setErrorMsg(res.error);
        toast.add({
          type: "error",
          title: isEditing ? "Host Update Failed" : "Host Creation Failed",
          description: res.error,
        });
        return;
      }

      toast.add({
        type: "success",
        title: isEditing ? "Hyper-V Host Updated" : "Hyper-V Host Added",
        description: `${res.data.hostname} saved to inventory.`,
      });
      onOpenChange(false);
    });
  };

  const handleDelete = () => {
    if (!host || !canEdit) return;
    setErrorMsg(null);
    startTransition(async () => {
      const res = await deleteHypervHostAction(host.id);
      if (!res.ok) {
        setErrorMsg(res.error);
        toast.add({
          type: "error",
          title: "Cannot Delete Host",
          description: res.error,
        });
        return;
      }
      toast.add({
        type: "success",
        title: "Hyper-V Host Deleted",
        description: `${host.hostname} removed from inventory.`,
      });
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? `Edit Hyper-V Host: ${host.hostname}`
              : "Add Hyper-V Host"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update physical host specifications, IP address, cluster assignment, or operational status."
              : "Register a physical Hyper-V hypervisor host in the infrastructure inventory."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg ? (
            <div className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {errorMsg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hv-host-hostname">Hostname *</Label>
              <Input
                id="hv-host-hostname"
                required
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder="e.g. SI-BP-HV01"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-ip">IPv4 / IPv6 Address</Label>
              <Input
                id="hv-host-ip"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="e.g. 10.31.1.50"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-cluster">Cluster Name</Label>
              <Input
                id="hv-host-cluster"
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                placeholder="e.g. CL-BP-PROD"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-location">Location / Datacenter</Label>
              <Input
                id="hv-host-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Ljubljana DC1"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-os">OS Version</Label>
              <Input
                id="hv-host-os"
                value={osVersion}
                onChange={(e) => setOsVersion(e.target.value)}
                placeholder="e.g. Windows Server 2022 Datacenter"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-role">Host Role</Label>
              <Input
                id="hv-host-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Production Hypervisor"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-cores">Physical CPU Cores</Label>
              <Input
                id="hv-host-cores"
                type="number"
                min={1}
                max={4096}
                value={cpuCores}
                onChange={(e) => setCpuCores(e.target.value)}
                placeholder="e.g. 32"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-ram">Physical RAM (GB)</Label>
              <Input
                id="hv-host-ram"
                type="number"
                min={1}
                max={65536}
                value={ramGb}
                onChange={(e) => setRamGb(e.target.value)}
                placeholder="e.g. 256"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-storage">Storage Capacity (TB)</Label>
              <Input
                id="hv-host-storage"
                type="number"
                step="0.1"
                min={0}
                max={10000}
                value={storageTb}
                onChange={(e) => setStorageTb(e.target.value)}
                placeholder="e.g. 12.5"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Operational Status</Label>
              <Select
                value={status}
                onValueChange={(val) =>
                  setStatus((val as HypervHostStatus) ?? "online")
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{HOST_STATUS_LABELS[status]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HYPERV_HOST_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {HOST_STATUS_LABELS[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hv-host-notes">Notes</Label>
            <Textarea
              id="hv-host-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Hardware model, iDRAC/iLO notes, maintenance schedule..."
              rows={2}
            />
          </div>

          <DialogFooter className="flex items-center justify-between gap-2">
            {isEditing && canEdit ? (
              <Button
                type="button"
                variant="destructive"
                size="default"
                disabled={isPending}
                onClick={handleDelete}
                className="mr-auto"
              >
                <Trash2Icon className="size-4" />
                Delete Host
              </Button>
            ) : null}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Saving..."
                  : isEditing
                  ? "Save Changes"
                  : "Create Host"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
