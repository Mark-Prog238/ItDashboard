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
  createHypervHostAction,
  deleteHypervHostAction,
  updateHypervHostAction,
} from "../actions/hyperv-actions";
import {
  HYPERV_HOST_STATUSES,
  type HypervHost,
  type HypervHostStatus,
} from "../types";

export interface HypervHostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  host: HypervHost | null;
  sessionKey?: number;
  canEdit: boolean;
}

export function HypervHostDialog({
  open,
  onOpenChange,
  host,
  sessionKey = 0,
  canEdit,
}: HypervHostDialogProps) {
  const { locale, t } = useLocale();
  const examplePrefix = locale === "sl" ? "npr." : "e.g.";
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
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const openKey = open
    ? `open:${sessionKey}:${host?.id ?? "new"}:${host?.updated_at ?? ""}`
    : "closed";
  const [prevOpenKey, setPrevOpenKey] = React.useState(openKey);

  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (open) {
      setHostname(host?.hostname ?? "");
      setIpAddress(host?.ip_address ?? "");
      setClusterName(host?.cluster_name ?? "");
      setLocation(host?.location ?? "");
      setOsVersion(host?.os_version ?? "");
      setRole(host?.role ?? "");
      setCpuCores(
        host?.cpu_cores !== null && host?.cpu_cores !== undefined
          ? String(host.cpu_cores)
          : ""
      );
      setRamGb(
        host?.ram_gb !== null && host?.ram_gb !== undefined
          ? String(host.ram_gb)
          : ""
      );
      setStorageTb(
        host?.storage_tb !== null && host?.storage_tb !== undefined
          ? String(host.storage_tb)
          : ""
      );
      setStatus(host?.status ?? "online");
      setNotes(host?.notes ?? "");
      setErrorMsg(null);
      setConfirmDelete(false);
    }
  }

  const hostStatusLabels: Record<HypervHostStatus, string> = {
    online: t("hyperv.hostStatuses.online"),
    offline: t("hyperv.hostStatuses.offline"),
    maintenance: t("hyperv.hostStatuses.maintenance"),
    decommissioned: t("hyperv.hostStatuses.decommissioned"),
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    setErrorMsg(null);

    const parsedCores = cpuCores.trim() ? Number(cpuCores.trim()) : null;
    const parsedRam = ramGb.trim() ? Number(ramGb.trim()) : null;
    const parsedStorage = storageTb.trim() ? Number(storageTb.trim()) : null;

    if (
      parsedCores !== null &&
      (!Number.isInteger(parsedCores) || parsedCores < 1)
    ) {
      setErrorMsg(t("hyperv.hostDialog.validationCores"));
      return;
    }
    if (
      parsedRam !== null &&
      (!Number.isInteger(parsedRam) || parsedRam < 1)
    ) {
      setErrorMsg(t("hyperv.hostDialog.validationRam"));
      return;
    }
    if (
      parsedStorage !== null &&
      (!Number.isFinite(parsedStorage) || parsedStorage < 0)
    ) {
      setErrorMsg(t("hyperv.hostDialog.validationStorage"));
      return;
    }

    startTransition(async () => {
      try {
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
            title: t("hyperv.hostDialog.saveFailed"),
            description: res.error,
          });
          return;
        }

        toast.add({
          type: "success",
          title: isEditing
            ? t("hyperv.hostDialog.updateSuccess")
            : t("hyperv.hostDialog.createSuccess"),
          description: t("hyperv.hostDialog.savedDesc", {
            name: res.data.hostname,
          }),
        });
        onOpenChange(false);
      } catch {
        setErrorMsg(t("hyperv.server.dbError"));
        toast.add({
          type: "error",
          title: t("hyperv.hostDialog.saveFailed"),
          description: t("hyperv.server.dbError"),
        });
      }
    });
  };

  const handleDelete = () => {
    if (!host || !canEdit || isPending) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setErrorMsg(null);
    startTransition(async () => {
      try {
        const res = await deleteHypervHostAction(host.id);
        if (!res.ok) {
          setErrorMsg(res.error);
          setConfirmDelete(false);
          toast.add({
            type: "error",
            title: t("hyperv.hostDialog.deleteFailed"),
            description: res.error,
          });
          return;
        }
        toast.add({
          type: "success",
          title: t("hyperv.hostDialog.deleteSuccess"),
          description: t("hyperv.hostDialog.deletedDesc", {
            name: host.hostname,
          }),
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
              ? `${t("hyperv.hostDialog.editTitle")}: ${host.hostname}`
              : t("hyperv.hostDialog.createTitle")}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? t("hyperv.hostDialog.editDesc", { name: host.hostname })
              : t("hyperv.hostDialog.createDesc")}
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
              <Label htmlFor="hv-host-hostname">
                {t("hyperv.hostDialog.hostname")}
              </Label>
              <Input
                id="hv-host-hostname"
                required
                disabled={isPending}
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder={`${examplePrefix} SI-BP-HV01`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-ip">
                {t("hyperv.hostDialog.ipAddress")}
              </Label>
              <Input
                id="hv-host-ip"
                disabled={isPending}
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder={`${examplePrefix} 10.31.1.50`}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-cluster">
                {t("hyperv.hostDialog.clusterName")}
              </Label>
              <Input
                id="hv-host-cluster"
                disabled={isPending}
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                placeholder={`${examplePrefix} CL-BP-PROD`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-location">
                {t("hyperv.hostDialog.location")}
              </Label>
              <Input
                id="hv-host-location"
                disabled={isPending}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={`${examplePrefix} Ljubljana DC1`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-os">
                {t("hyperv.hostDialog.osVersion")}
              </Label>
              <Input
                id="hv-host-os"
                disabled={isPending}
                value={osVersion}
                onChange={(e) => setOsVersion(e.target.value)}
                placeholder="Windows Server 2022 Datacenter"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-role">
                {t("hyperv.vmDialog.role")}
              </Label>
              <Input
                id="hv-host-role"
                disabled={isPending}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={
                  locale === "sl"
                    ? "Produkcijski hipervizor"
                    : "Production Hypervisor"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-cores">
                {t("hyperv.hostDialog.cpuCores")}
              </Label>
              <Input
                id="hv-host-cores"
                type="number"
                disabled={isPending}
                min={1}
                max={4096}
                value={cpuCores}
                onChange={(e) => setCpuCores(e.target.value)}
                placeholder="32"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-ram">
                {t("hyperv.hostDialog.ramGb")}
              </Label>
              <Input
                id="hv-host-ram"
                type="number"
                disabled={isPending}
                min={1}
                max={65536}
                value={ramGb}
                onChange={(e) => setRamGb(e.target.value)}
                placeholder="256"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hv-host-storage">
                {t("hyperv.hostDialog.storageTb")}
              </Label>
              <Input
                id="hv-host-storage"
                type="number"
                disabled={isPending}
                step="0.01"
                min={0}
                max={10000}
                value={storageTb}
                onChange={(e) => setStorageTb(e.target.value)}
                placeholder="12.50"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("hyperv.hostDialog.status")}</Label>
              <Select
                value={status}
                onValueChange={(val) =>
                  setStatus((val as HypervHostStatus) ?? "online")
                }
                disabled={isPending}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{hostStatusLabels[status]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HYPERV_HOST_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {hostStatusLabels[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hv-host-notes">
              {t("hyperv.hostDialog.notes")}
            </Label>
            <Textarea
              id="hv-host-notes"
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
              <Button type="submit" disabled={isPending}>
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
