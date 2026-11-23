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
  createHypervVmAction,
  deleteHypervVmAction,
  updateHypervVmAction,
} from "../actions/hyperv-actions";
import {
  HYPERV_VM_STATUSES,
  type HypervHost,
  type HypervVm,
  type HypervVmStatus,
} from "../types";

const VM_STATUS_LABELS: Record<HypervVmStatus, string> = {
  running: "Running",
  stopped: "Stopped",
  paused: "Paused",
  maintenance: "Maintenance",
  decommissioned: "Decommissioned",
};

export interface HypervVmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vm: HypervVm | null;
  hosts: HypervHost[];
  defaultHostId?: number | null;
  canEdit: boolean;
}

export function HypervVmDialog({
  open,
  onOpenChange,
  vm,
  hosts,
  defaultHostId,
  canEdit,
}: HypervVmDialogProps) {
  const isEditing = vm !== null;

  const initialHostId =
    vm?.host_id ?? defaultHostId ?? hosts[0]?.id ?? 0;

  const [hostId, setHostId] = React.useState<string>(
    initialHostId > 0 ? String(initialHostId) : ""
  );
  const [vmName, setVmName] = React.useState(vm?.vm_name ?? "");
  const [ipAddress, setIpAddress] = React.useState(vm?.ip_address ?? "");
  const [os, setOs] = React.useState(vm?.os ?? "");
  const [role, setRole] = React.useState(vm?.role ?? "");
  const [status, setStatus] = React.useState<HypervVmStatus>(
    vm?.status ?? "running"
  );
  const [vcpu, setVcpu] = React.useState(String(vm?.vcpu ?? 2));
  const [ramGb, setRamGb] = React.useState(String(vm?.ram_gb ?? 4));
  const [diskGb, setDiskGb] = React.useState(
    vm?.disk_gb !== null && vm?.disk_gb !== undefined
      ? String(vm.disk_gb)
      : ""
  );
  const [generation, setGeneration] = React.useState<string>(
    vm?.generation ? String(vm.generation) : "2"
  );
  const [notes, setNotes] = React.useState(vm?.notes ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const selectedHost = hosts.find((h) => String(h.id) === hostId);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedHostId = Number(hostId);
    const parsedVcpu = Number(vcpu.trim());
    const parsedRam = Number(ramGb.trim());
    const parsedDisk = diskGb.trim() ? Number(diskGb.trim()) : null;
    const parsedGen: 1 | 2 | null =
      generation === "1" ? 1 : generation === "2" ? 2 : null;

    if (!Number.isInteger(parsedHostId) || parsedHostId < 1) {
      setErrorMsg("Please select a valid Hyper-V host.");
      return;
    }
    if (!Number.isInteger(parsedVcpu) || parsedVcpu < 1) {
      setErrorMsg("vCPU must be an integer >= 1.");
      return;
    }
    if (!Number.isFinite(parsedRam) || parsedRam <= 0) {
      setErrorMsg("RAM (GB) must be greater than 0.");
      return;
    }
    if (
      parsedDisk !== null &&
      (!Number.isInteger(parsedDisk) || parsedDisk < 1)
    ) {
      setErrorMsg("Disk (GB) must be a positive whole number.");
      return;
    }

    startTransition(async () => {
      const payload = {
        host_id: parsedHostId,
        vm_name: vmName.trim(),
        ip_address: ipAddress.trim() || null,
        os: os.trim() || null,
        role: role.trim() || null,
        status,
        vcpu: parsedVcpu,
        ram_gb: parsedRam,
        disk_gb: parsedDisk,
        generation: parsedGen,
        notes: notes.trim() || null,
      };

      const res =
        isEditing && vm
          ? await updateHypervVmAction({ ...payload, id: vm.id })
          : await createHypervVmAction(payload);

      if (!res.ok) {
        setErrorMsg(res.error);
        toast.add({
          type: "error",
          title: isEditing ? "VM Update Failed" : "VM Creation Failed",
          description: res.error,
        });
        return;
      }

      toast.add({
        type: "success",
        title: isEditing ? "Virtual Machine Updated" : "Virtual Machine Added",
        description: `${res.data.vm_name} saved to inventory.`,
      });
      onOpenChange(false);
    });
  };

  const handleDelete = () => {
    if (!vm || !canEdit) return;
    setErrorMsg(null);
    startTransition(async () => {
      const res = await deleteHypervVmAction(vm.id);
      if (!res.ok) {
        setErrorMsg(res.error);
        toast.add({
          type: "error",
          title: "Cannot Delete VM",
          description: res.error,
        });
        return;
      }
      toast.add({
        type: "success",
        title: "Virtual Machine Deleted",
        description: `${vm.vm_name} removed from inventory.`,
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
              ? `Edit Virtual Machine: ${vm.vm_name}`
              : "Add Virtual Machine"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update VM assignment, network IP, Guest OS, allocated vCPU/RAM, or operational state."
              : "Register a Hyper-V virtual machine under an existing physical hypervisor host."}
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
              <Label>Parent Hyper-V Host *</Label>
              <Select
                value={hostId}
                onValueChange={(val) => setHostId(val ?? "")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {selectedHost
                      ? `${selectedHost.hostname}${
                          selectedHost.ip_address
                            ? ` (${selectedHost.ip_address})`
                            : ""
                        }`
                      : "Select Host"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {hosts.map((h) => (
                    <SelectItem key={h.id} value={String(h.id)}>
                      {h.hostname}
                      {h.ip_address ? ` (${h.ip_address})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-name">VM Name *</Label>
              <Input
                id="hv-vm-name"
                required
                value={vmName}
                onChange={(e) => setVmName(e.target.value)}
                placeholder="e.g. SI-BP-SQL01"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-ip">IPv4 / IPv6 Address</Label>
              <Input
                id="hv-vm-ip"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="e.g. 10.31.2.15"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-os">Guest OS</Label>
              <Input
                id="hv-vm-os"
                value={os}
                onChange={(e) => setOs(e.target.value)}
                placeholder="e.g. Ubuntu 24.04 LTS / Windows Server 2022"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-role">Role / Application</Label>
              <Input
                id="hv-vm-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Domain Controller / ERP Database"
              />
            </div>

            <div className="space-y-1.5">
              <Label>VM Status</Label>
              <Select
                value={status}
                onValueChange={(val) =>
                  setStatus((val as HypervVmStatus) ?? "running")
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{VM_STATUS_LABELS[status]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HYPERV_VM_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {VM_STATUS_LABELS[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-vcpu">Allocated vCPU *</Label>
              <Input
                id="hv-vm-vcpu"
                type="number"
                required
                min={1}
                max={512}
                value={vcpu}
                onChange={(e) => setVcpu(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-ram">Allocated RAM (GB) *</Label>
              <Input
                id="hv-vm-ram"
                type="number"
                required
                step="0.5"
                min={0.25}
                max={16384}
                value={ramGb}
                onChange={(e) => setRamGb(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-disk">Provisioned Disk (GB)</Label>
              <Input
                id="hv-vm-disk"
                type="number"
                min={1}
                max={1048576}
                value={diskGb}
                onChange={(e) => setDiskGb(e.target.value)}
                placeholder="e.g. 250"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Hyper-V Generation</Label>
              <Select
                value={generation}
                onValueChange={(val) => setGeneration(val ?? "2")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {generation === "1"
                      ? "Generation 1"
                      : generation === "2"
                      ? "Generation 2"
                      : "Unspecified"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">Generation 2 (UEFI)</SelectItem>
                  <SelectItem value="1">Generation 1 (BIOS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hv-vm-notes">Notes</Label>
            <Textarea
              id="hv-vm-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Backup policy, service owner, maintenance window..."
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
                Delete VM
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
              <Button type="submit" disabled={isPending || hosts.length === 0}>
                {isPending
                  ? "Saving..."
                  : isEditing
                  ? "Save Changes"
                  : "Create VM"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
