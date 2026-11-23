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
import { useUserDialog } from "../stores/use-user-dialog";
import {
  createPosUserAction,
  updatePosUserAction,
} from "../functions/pos-users-actions";

const toast = {
  ...baseToast,
  error: (title: string, description?: string) =>
    baseToast.add({ title, description, type: "error" }),
  success: (title: string, description?: string) =>
    baseToast.add({ title, description, type: "success" }),
};

export default function PosUsersEditRowForm() {
  const { mode, selectedUser, closeDialog } = useUserDialog();
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [errorState, setErrorState] = React.useState<{
    key: string;
    message: string;
  } | null>(null);

  const isOpen = mode === "create" || (mode === "edit" && !!selectedUser);
  const isCreate = mode === "create";
  const formKey = String(selectedUser?.ValkirePosUserID ?? "create-user");
  const formError =
    errorState && errorState.key === formKey ? errorState.message : null;
  const setFormError = (message: string | null) =>
    setErrorState(message ? { key: formKey, message } : null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const formData = new FormData(e.currentTarget);

    const firstName = String(formData.get("FirstName") ?? "").trim();
    const lastName = String(formData.get("LastName") ?? "").trim();
    const username = String(formData.get("Username") ?? "").trim();
    const vat = String(formData.get("VAT") ?? "").trim();
    const email = String(formData.get("Email") ?? "").trim();
    const phone = String(formData.get("Phone") ?? "").trim();
    const initialSecret = String(formData.get("initialSecret") ?? "").trim();

    if (!firstName || !lastName || !username) {
      const msg = "Polja First Name, Last Name in Username so obvezna.";
      setFormError(msg);
      toast.error("Validacijska napaka", msg);
      return;
    }

    startTransition(async () => {
      if (isCreate) {
        const res = await createPosUserAction({
          FirstName: firstName,
          LastName: lastName,
          Username: username,
          initialSecret: initialSecret || "BP-POS-INIT",
          VAT: vat || null,
          Email: email || null,
          Phone: phone || null,
        });

        if (!res.ok) {
          setFormError(res.error);
          toast.error("Dodajanje operaterja ni uspelo", res.error);
          return;
        }

        toast.add({
          title: "Operater dodan",
          description: res.message,
          type: "success",
        });
        router.refresh();
        closeDialog();
        return;
      }

      if (!selectedUser) return;

      const res = await updatePosUserAction({
        ValkirePosUserID: selectedUser.ValkirePosUserID,
        FirstName: firstName,
        LastName: lastName,
        Username: username,
        VAT: vat || null,
        Email: email || null,
        Phone: phone || null,
      });

      if (!res.ok) {
        setFormError(res.error);
        toast.error("Posodobitev operaterja ni uspela", res.error);
        return;
      }

      toast.add({
        title: "Operater posodobljen",
        description: res.message,
        type: "success",
      });
      router.refresh();
      closeDialog();
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent key={selectedUser?.ValkirePosUserID ?? "create-user"}>
        <DialogHeader>
          <DialogTitle className="font-semibold">
            {isCreate ? "Dodaj novega POS operaterja" : "Posodobi operaterja"}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? "Vnesite podatke za novega MobilePOS operaterja / voznika."
              : "Uredite osebne podatke, uporabniško ime in davčno številko operaterja."}
          </DialogDescription>
        </DialogHeader>

        <form
          key={selectedUser?.ValkirePosUserID ?? "create-user"}
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError}
            </div>
          ) : null}

          <FieldGroup>
            {!isCreate && selectedUser ? (
              <Field>
                <Label htmlFor="user-id">ValkirePosUserID</Label>
                <Input
                  id="user-id"
                  name="user-id"
                  disabled
                  className="tabular-nums"
                  defaultValue={String(selectedUser.ValkirePosUserID)}
                />
              </Field>
            ) : null}

            <Field>
              <Label htmlFor="FirstName">First Name *</Label>
              <Input
                id="FirstName"
                name="FirstName"
                required
                maxLength={50}
                placeholder="npr. Janez"
                defaultValue={selectedUser?.FirstName ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="LastName">Last Name *</Label>
              <Input
                id="LastName"
                name="LastName"
                required
                maxLength={50}
                placeholder="npr. Novak"
                defaultValue={selectedUser?.LastName ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Username">Username *</Label>
              <Input
                id="Username"
                name="Username"
                required
                maxLength={50}
                placeholder="npr. jnovak"
                defaultValue={selectedUser?.Username ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="VAT">VAT (Davčna številka)</Label>
              <Input
                id="VAT"
                name="VAT"
                maxLength={50}
                className="tabular-nums"
                placeholder="npr. 12345678"
                defaultValue={selectedUser?.VAT ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Email">Email</Label>
              <Input
                id="Email"
                name="Email"
                type="email"
                maxLength={50}
                placeholder="npr. janez.novak@butanplin.si"
                defaultValue={selectedUser?.Email ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Phone">Phone</Label>
              <Input
                id="Phone"
                name="Phone"
                maxLength={50}
                className="tabular-nums"
                placeholder="npr. +386 41 000 000"
                defaultValue={selectedUser?.Phone ?? ""}
              />
            </Field>

            {isCreate ? (
              <Field>
                <Label htmlFor="initialSecret">Initial POS PIN / Credential</Label>
                <Input
                  id="initialSecret"
                  name="initialSecret"
                  type="password"
                  maxLength={50}
                  autoComplete="new-password"
                  placeholder="Začetni PIN ali geslo (min 4 znaki)"
                />
              </Field>
            ) : null}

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
                    ? "Create operator"
                    : "Save changes"}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
