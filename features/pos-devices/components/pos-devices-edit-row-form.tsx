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
  const { mode, selectedDevice, closeEdit } = useDeviceDialog();
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [errorState, setErrorState] = React.useState<{
    key: string;
    message: string;
  } | null>(null);

  const isOpen = mode === "create" || (mode === "edit" && !!selectedDevice);
  const isCreate = mode === "create";
  const formKey = selectedDevice
    ? String(selectedDevice.ValkirePosUnitID)
    : "create-device";
  const formError =
    errorState && errorState.key === formKey ? errorState.message : null;
  const setFormError = (message: string | null) =>
    setErrorState(message ? { key: formKey, message } : null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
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
      const msg = "Polja Reg (Vehicle), FiscBusinessPremiseID in FiscElectronicDeviceID so obvezna.";
      setFormError(msg);
      toast.error("Validacijska napaka", msg);
      return;
    }

    startTransition(async () => {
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
          setFormError(res.error);
          toast.error("Dodajanje POS enote ni uspelo", res.error);
          return;
        }

        toast.add({
          title: "POS enota dodana",
          description: res.message,
          type: "success",
        });
        router.refresh();
        closeEdit();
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
        setFormError(res.error);
        toast.error("Posodobitev POS enote ni uspela", res.error);
        return;
      }

      toast.add({
        title: "POS enota posodobljena",
        description: res.message,
        type: "success",
      });
      router.refresh();
      closeEdit();
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeEdit()}>
      <DialogContent key={formKey}>
        <DialogHeader>
          <DialogTitle className="font-semibold">
            {isCreate ? "Dodaj novo POS enoto" : "Posodobi podatke vozila"}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? "Vnesite podatke za nov MobilePOS terminal in davčno blagajno."
              : "Uredite registracijo vozila, IP naslov in oznake davčne blagajne."}
          </DialogDescription>
        </DialogHeader>

        <form key={formKey} onSubmit={handleSubmit} className="space-y-4">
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
                <Label htmlFor="id">ValkirePosUnitID</Label>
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
              <Label htmlFor="vehicle">Reg (Vehicle) *</Label>
              <Input
                id="vehicle"
                name="vehicle"
                required
                maxLength={50}
                placeholder="npr. LJ-BP-001"
                defaultValue={selectedDevice?.Vehicle ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="name">Unit Name</Label>
              <Input
                id="name"
                name="name"
                maxLength={50}
                placeholder="npr. POS Enota 01"
                defaultValue={
                  selectedDevice?.Name ?? selectedDevice?.Vehicle ?? ""
                }
              />
            </Field>

            <Field>
              <Label htmlFor="PosCurrentIPV4">PosCurrentIPV4</Label>
              <Input
                id="PosCurrentIPV4"
                name="PosCurrentIPV4"
                maxLength={50}
                className="tabular-nums"
                placeholder="npr. 10.31.10.101"
                defaultValue={selectedDevice?.PosCurrentIPV4 ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="FiscBusinessPremiseID">
                FiscBusinessPremiseID *
              </Label>
              <Input
                id="FiscBusinessPremiseID"
                name="FiscBusinessPremiseID"
                required
                maxLength={50}
                placeholder="npr. BP01"
                defaultValue={selectedDevice?.FiscBusinessPremiseID ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="FiscElectronicDeviceID">
                FiscElectronicDeviceID *
              </Label>
              <Input
                id="FiscElectronicDeviceID"
                name="FiscElectronicDeviceID"
                required
                maxLength={50}
                placeholder="npr. POS01"
                defaultValue={selectedDevice?.FiscElectronicDeviceID ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                name="description"
                maxLength={50}
                placeholder="Opcijski opis enote"
                defaultValue={selectedDevice?.Description ?? ""}
              />
            </Field>

            <DialogFooter className="pt-2">
              <DialogClose
                render={
                  <Button type="button" variant="outline" disabled={isPending}>
                    Cancel
                  </Button>
                }
              />
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Saving..."
                  : isCreate
                    ? "Create device"
                    : "Save changes"}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
