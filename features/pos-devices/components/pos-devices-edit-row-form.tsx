"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { toast as baseToast } from "@/components/ui/toast";
import { useTranslations } from "@/lib/i18n/client";
import { useDeviceDialog } from "../stores/use-device-dialog";
import {
  createDeviceAction,
  updateDeviceAction,
} from "@/features/pos-devices/functions/pos-devices-functions-update-device";

const toast = {
  ...baseToast,
  error: (title: string, description?: string) =>
    baseToast.add({ title, description, type: "error" }),
  success: (title: string, description?: string) =>
    baseToast.add({ title, description, type: "success" }),
};

export default function PosDevicesEditRowForm() {
  const { open, mode, selectedDevice, sessionId, closeEdit, clearSelection } =
    useDeviceDialog();
  const router = useRouter();
  const t = useTranslations();
  const [isPending, startTransition] = React.useTransition();
  const [errorState, setErrorState] = React.useState<{
    sessionId: number;
    message: string;
  } | null>(null);

  const isEditOrCreate =
    mode === "create" || (mode === "edit" && !!selectedDevice);
  const isOpen = open && isEditOrCreate;
  const isCreate = mode === "create";
  const formError =
    errorState && errorState.sessionId === sessionId ? errorState.message : null;
  const setFormError = (message: string | null) =>
    setErrorState(message ? { sessionId, message } : null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    setFormError(null);
    const formData = new FormData(e.currentTarget);

    const vehicle = String(formData.get("vehicle") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const ipv4 = String(formData.get("PosCurrentIPV4") ?? "").trim();
    const premiseId = String(
      formData.get("FiscBusinessPremiseID") ?? ""
    ).trim();
    const deviceId = String(
      formData.get("FiscElectronicDeviceID") ?? ""
    ).trim();

    if (!vehicle || !premiseId || !deviceId) {
      const msg = t("posDevices.validationRequiredClient");
      setFormError(msg);
      toast.error(t("posDevices.validationErrorTitle"), msg);
      return;
    }

    const submitSession = sessionId;

    startTransition(async () => {
      try {
        if (isCreate) {
          const res = await createDeviceAction({
            Vehicle: vehicle,
            Name: name || vehicle,
            Description: description || null,
            PosCurrentIPV4: ipv4 || null,
            FiscBusinessPremiseID: premiseId,
            FiscElectronicDeviceID: deviceId,
          });

          if (!res.ok) {
            if (useDeviceDialog.getState().sessionId === submitSession) {
              setFormError(res.error);
            }
            toast.error(t("posDevices.createFailedTitle"), res.error);
            return;
          }

          toast.success(t("posDevices.createSuccessTitle"), res.message);
          router.refresh();
          if (useDeviceDialog.getState().sessionId === submitSession) {
            closeEdit();
          }
          return;
        }

        if (!selectedDevice) return;

        const res = await updateDeviceAction({
          ValkirePosUnitID: selectedDevice.ValkirePosUnitID,
          Vehicle: vehicle,
          Name: name || selectedDevice.Name || vehicle,
          Description: description || null,
          PosCurrentIPV4: ipv4 || null,
          FiscBusinessPremiseID: premiseId,
          FiscElectronicDeviceID: deviceId,
        });

        if (!res.ok) {
          if (useDeviceDialog.getState().sessionId === submitSession) {
            setFormError(res.error);
          }
          toast.error(t("posDevices.updateFailedTitle"), res.error);
          return;
        }

        toast.success(t("posDevices.updateSuccessTitle"), res.message);
        router.refresh();
        if (useDeviceDialog.getState().sessionId === submitSession) {
          closeEdit();
        }
      } catch {
        const msg = t("posDevices.unexpectedError");
        if (useDeviceDialog.getState().sessionId === submitSession) {
          setFormError(msg);
        }
        toast.error(
          isCreate
            ? t("posDevices.createFailedTitle")
            : t("posDevices.updateFailedTitle"),
          msg
        );
      }
    });
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) {
          closeEdit();
        }
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          clearSelection();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-semibold">
            {isCreate
              ? t("posDevices.dialogCreateTitle")
              : t("posDevices.dialogEditTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? t("posDevices.dialogCreateDesc")
              : t("posDevices.dialogEditDesc")}
          </DialogDescription>
        </DialogHeader>

        <form key={sessionId} onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError}
            </div>
          ) : null}

          <FieldGroup>
            {!isCreate && selectedDevice ? (
              <Field>
                <Label htmlFor="id">{t("posDevices.fieldId")}</Label>
                <Input
                  id="id"
                  name="id"
                  disabled
                  className="tabular-nums"
                  defaultValue={String(selectedDevice.ValkirePosUnitID)}
                />
              </Field>
            ) : null}

            <Field>
              <Label htmlFor="vehicle">{t("posDevices.fieldVehicle")}</Label>
              <Input
                id="vehicle"
                name="vehicle"
                required
                maxLength={50}
                placeholder={t("posDevices.fieldVehiclePlaceholder")}
                defaultValue={selectedDevice?.Vehicle ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="name">{t("posDevices.fieldName")}</Label>
              <Input
                id="name"
                name="name"
                maxLength={50}
                placeholder={t("posDevices.fieldNamePlaceholder")}
                defaultValue={
                  selectedDevice?.Name ?? selectedDevice?.Vehicle ?? ""
                }
              />
            </Field>

            <Field>
              <Label htmlFor="PosCurrentIPV4">{t("posDevices.fieldIp")}</Label>
              <Input
                id="PosCurrentIPV4"
                name="PosCurrentIPV4"
                maxLength={50}
                className="tabular-nums"
                placeholder={t("posDevices.fieldIpPlaceholder")}
                defaultValue={selectedDevice?.PosCurrentIPV4 ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="FiscBusinessPremiseID">
                {t("posDevices.fieldPremiseId")}
              </Label>
              <Input
                id="FiscBusinessPremiseID"
                name="FiscBusinessPremiseID"
                required
                maxLength={50}
                placeholder={t("posDevices.fieldPremiseIdPlaceholder")}
                defaultValue={selectedDevice?.FiscBusinessPremiseID ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="FiscElectronicDeviceID">
                {t("posDevices.fieldDeviceId")}
              </Label>
              <Input
                id="FiscElectronicDeviceID"
                name="FiscElectronicDeviceID"
                required
                maxLength={50}
                placeholder={t("posDevices.fieldDeviceIdPlaceholder")}
                defaultValue={selectedDevice?.FiscElectronicDeviceID ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="description">
                {t("posDevices.fieldDescription")}
              </Label>
              <Input
                id="description"
                name="description"
                maxLength={50}
                placeholder={t("posDevices.fieldDescriptionPlaceholder")}
                defaultValue={selectedDevice?.Description ?? ""}
              />
            </Field>

            <DialogFooter className="pt-2">
              <DialogClose
                render={
                  <Button type="button" variant="outline" disabled={isPending}>
                    {t("common.cancel")}
                  </Button>
                }
              />
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? t("common.saving")
                  : isCreate
                    ? t("posDevices.saveCreate")
                    : t("posDevices.saveEdit")}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
