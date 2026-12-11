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
import { useLocale } from "@/lib/i18n/client";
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

export interface HypervVmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vm: HypervVm | null;
  hosts: HypervHost[];
  defaultHostId?: number | null;
  sessionKey?: number;
  canEdit: boolean;
}

export function HypervVmDialog({
  open,
  onOpenChange,
  vm,
  hosts,
  defaultHostId,
  sessionKey = 0,
  canEdit,
}: HypervVmDialogProps) {
  const { locale, t } = useLocale();
  const examplePrefix = locale === "sl" ? "npr." : "e.g.";
  const isEditing = vm !== null;

  const initialHostId = vm?.host_id ?? defaultHostId ?? hosts[0]?.id ?? 0;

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
    vm?.disk_gb !== null && vm?.disk_gb !== undefined ? String(vm.disk_gb) : ""
  );
  const [generation, setGeneration] = React.useState<string>(
    vm ? (vm.generation ? String(vm.generation) : "unspecified") : "2"
  );
  const [notes, setNotes] = React.useState(vm?.notes ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const openKey = open
    ? `open:${sessionKey}:${vm?.id ?? "new"}:${vm?.updated_at ?? ""}:${defaultHostId ?? ""}`
    : "closed";
  const [prevOpenKey, setPrevOpenKey] = React.useState(openKey);

  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (open) {
      const nextHostId = vm?.host_id ?? defaultHostId ?? hosts[0]?.id ?? 0;
      setHostId(nextHostId > 0 ? String(nextHostId) : "");
      setVmName(vm?.vm_name ?? "");
      setIpAddress(vm?.ip_address ?? "");
      setOs(vm?.os ?? "");
      setRole(vm?.role ?? "");
      setStatus(vm?.status ?? "running");
      setVcpu(String(vm?.vcpu ?? 2));
      setRamGb(String(vm?.ram_gb ?? 4));
      setDiskGb(
        vm?.disk_gb !== null && vm?.disk_gb !== undefined
          ? String(vm.disk_gb)
          : ""
      );
      setGeneration(
        vm ? (vm.generation ? String(vm.generation) : "unspecified") : "2"
      );
      setNotes(vm?.notes ?? "");
      setErrorMsg(null);
      setConfirmDelete(false);
    }
  }

  const vmStatusLabels: Record<HypervVmStatus, string> = {
    running: t("hyperv.vmStatuses.running"),
    stopped: t("hyperv.vmStatuses.stopped"),
    paused: t("hyperv.vmStatuses.paused"),
    maintenance: t("hyperv.vmStatuses.maintenance"),
    decommissioned: t("hyperv.vmStatuses.decommissioned"),
  };

  const selectedHost = hosts.find((h) => String(h.id) === hostId);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    setErrorMsg(null);

    const parsedHostId = Number(hostId);
    const parsedVcpu = Number(vcpu.trim());
    const parsedRam = Number(ramGb.trim());
    const parsedDisk = diskGb.trim() ? Number(diskGb.trim()) : null;
    const parsedGen: 1 | 2 | null =
      generation === "1" ? 1 : generation === "2" ? 2 : null;

    if (!Number.isInteger(parsedHostId) || parsedHostId < 1) {
      setErrorMsg(t("hyperv.vmDialog.validationHost"));
      return;
    }
    if (!Number.isInteger(parsedVcpu) || parsedVcpu < 1) {
      setErrorMsg(t("hyperv.vmDialog.validationVcpu"));
      return;
    }
    if (!Number.isFinite(parsedRam) || parsedRam < 0.25) {
      setErrorMsg(t("hyperv.vmDialog.validationRam"));
      return;
    }
    if (
      parsedDisk !== null &&
      (!Number.isInteger(parsedDisk) || parsedDisk < 1)
    ) {
      setErrorMsg(t("hyperv.vmDialog.validationDisk"));
      return;
    }

    startTransition(async () => {
      try {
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
            title: t("hyperv.vmDialog.saveFailed"),
            description: res.error,
          });
          return;
        }

        toast.add({
          type: "success",
          title: isEditing
            ? t("hyperv.vmDialog.updateSuccess")
            : t("hyperv.vmDialog.createSuccess"),
          description: t("hyperv.vmDialog.savedDesc", {
            name: res.data.vm_name,
          }),
        });
        onOpenChange(false);
      } catch {
        setErrorMsg(t("hyperv.server.dbError"));
        toast.add({
          type: "error",
          title: t("hyperv.vmDialog.saveFailed"),
          description: t("hyperv.server.dbError"),
        });
      }
    });
  };

  const handleDelete = () => {
    if (!vm || !canEdit || isPending) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setErrorMsg(null);
    startTransition(async () => {
      try {
        const res = await deleteHypervVmAction(vm.id);
        if (!res.ok) {
          setErrorMsg(res.error);
          setConfirmDelete(false);
          toast.add({
            type: "error",
            title: t("hyperv.vmDialog.deleteFailed"),
            description: res.error,
          });
          return;
        }
        toast.add({
          type: "success",
          title: t("hyperv.vmDialog.deleteSuccess"),
          description: t("hyperv.vmDialog.deletedDesc", { name: vm.vm_name }),
        });
        onOpenChange(false);
      } catch {
        setErrorMsg(t("hyperv.server.dbError"));
        setConfirmDelete(false);
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) {
          setConfirmDelete(false);
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? `${t("hyperv.vmDialog.editTitle")}: ${vm.vm_name}`
              : t("hyperv.vmDialog.createTitle")}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? t("hyperv.vmDialog.editDesc", { name: vm.vm_name })
              : t("hyperv.vmDialog.createDesc")}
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
              <Label>{t("hyperv.vmDialog.host")}</Label>
              <Select
                value={hostId}
                onValueChange={(val) => setHostId(val ?? "")}
                disabled={isPending}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {selectedHost
                      ? `${selectedHost.hostname}${
                          selectedHost.ip_address
                            ? ` (${selectedHost.ip_address})`
                            : ""
                        }`
                      : t("hyperv.vmDialog.selectHostPlaceholder")}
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
              <Label htmlFor="hv-vm-name">{t("hyperv.vmDialog.vmName")}</Label>
              <Input
                id="hv-vm-name"
                required
                disabled={isPending}
                value={vmName}
                onChange={(e) => setVmName(e.target.value)}
                placeholder={`${examplePrefix} SI-BP-SQL01`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-ip">{t("hyperv.vmDialog.ipAddress")}</Label>
              <Input
                id="hv-vm-ip"
                disabled={isPending}
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder={`${examplePrefix} 10.31.2.15`}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-os">{t("hyperv.vmDialog.osName")}</Label>
              <Input
                id="hv-vm-os"
                disabled={isPending}
                value={os}
                onChange={(e) => setOs(e.target.value)}
                placeholder="Ubuntu 24.04 / Windows Server 2022"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-role">{t("hyperv.vmDialog.role")}</Label>
              <Input
                id="hv-vm-role"
                disabled={isPending}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={
                  locale === "sl"
                    ? "Domenski krmilnik / ERP baza"
                    : "Domain Controller / ERP DB"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("hyperv.vmDialog.status")}</Label>
              <Select
                value={status}
                onValueChange={(val) =>
                  setStatus((val as HypervVmStatus) ?? "running")
                }
                disabled={isPending}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{vmStatusLabels[status]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HYPERV_VM_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {vmStatusLabels[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-vcpu">
                {t("hyperv.vmDialog.vcpuCount")}
              </Label>
              <Input
                id="hv-vm-vcpu"
                type="number"
                required
                disabled={isPending}
                min={1}
                max={512}
                value={vcpu}
                onChange={(e) => setVcpu(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-ram">{t("hyperv.vmDialog.ramGb")}</Label>
              <Input
                id="hv-vm-ram"
                type="number"
                required
                disabled={isPending}
                step="0.25"
                min={0.25}
                max={16384}
                value={ramGb}
                onChange={(e) => setRamGb(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-vm-disk">
                {t("hyperv.vmDialog.storageGb")}
              </Label>
              <Input
                id="hv-vm-disk"
                type="number"
                disabled={isPending}
                min={1}
                max={1048576}
                value={diskGb}
                onChange={(e) => setDiskGb(e.target.value)}
                placeholder="250"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("hyperv.vmDialog.generation")}</Label>
              <Select
                value={generation}
                onValueChange={(val) => setGeneration(val ?? "2")}
                disabled={isPending}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {generation === "1"
                      ? t("hyperv.vmDialog.gen1")
                      : generation === "2"
                        ? t("hyperv.vmDialog.gen2")
                        : t("common.unspecified")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">{t("hyperv.vmDialog.gen2")}</SelectItem>
                  <SelectItem value="1">{t("hyperv.vmDialog.gen1")}</SelectItem>
                  <SelectItem value="unspecified">
                    {t("common.unspecified")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hv-vm-notes">{t("hyperv.vmDialog.notes")}</Label>
            <Textarea
              id="hv-vm-notes"
              disabled={isPending}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2">
            {isEditing && canEdit ? (
              <Button
                type="button"
                variant="destructive"
                size="default"
                disabled={isPending}
                onClick={handleDelete}
                className="mr-auto"
                title={
                  confirmDelete ? t("hyperv.confirmDeleteWarning") : undefined
                }
              >
                <Trash2Icon className="size-4" />
                {confirmDelete ? t("common.confirmDelete") : t("common.delete")}
              </Button>
            ) : null}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setConfirmDelete(false);
                  onOpenChange(false);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isPending || hosts.length === 0}
              >
                {isPending
                  ? t("common.saving")
                  : isEditing
                    ? t("common.save")
                    : t("common.create")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
