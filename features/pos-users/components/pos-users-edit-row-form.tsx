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
  const { open, mode, selectedUser, sessionId, closeDialog, clearSelection } =
    useUserDialog();
  const router = useRouter();
  const t = useTranslations();
  const [isPending, startTransition] = React.useTransition();
  const [errorState, setErrorState] = React.useState<{
    sessionId: number;
    message: string;
  } | null>(null);

  const isEditOrCreate =
    mode === "create" || (mode === "edit" && !!selectedUser);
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

    const firstName = String(formData.get("FirstName") ?? "").trim();
    const lastName = String(formData.get("LastName") ?? "").trim();
    const username = String(formData.get("Username") ?? "").trim();
    const vat = String(formData.get("VAT") ?? "").trim();
    const email = String(formData.get("Email") ?? "").trim();
    const phone = String(formData.get("Phone") ?? "").trim();
    const initialSecret = String(formData.get("initialSecret") ?? "").trim();

    if (!firstName || !lastName || !username) {
      const msg = t("posUsers.validationRequiredClient");
      setFormError(msg);
      toast.error(t("posDevices.validationErrorTitle"), msg);
      return;
    }

    const submitSession = sessionId;

    startTransition(async () => {
      try {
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
            if (useUserDialog.getState().sessionId === submitSession) {
              setFormError(res.error);
            }
            toast.error(t("posUsers.createFailedTitle"), res.error);
            return;
          }

          toast.success(t("posUsers.createSuccessTitle"), res.message);
          router.refresh();
          if (useUserDialog.getState().sessionId === submitSession) {
            closeDialog();
          }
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
          if (useUserDialog.getState().sessionId === submitSession) {
            setFormError(res.error);
          }
          toast.error(t("posUsers.updateFailedTitle"), res.error);
          return;
        }

        toast.success(t("posUsers.updateSuccessTitle"), res.message);
        router.refresh();
        if (useUserDialog.getState().sessionId === submitSession) {
          closeDialog();
        }
      } catch {
        const msg = t("posDevices.unexpectedError");
        if (useUserDialog.getState().sessionId === submitSession) {
          setFormError(msg);
        }
        toast.error(
          isCreate
            ? t("posUsers.createFailedTitle")
            : t("posUsers.updateFailedTitle"),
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
          closeDialog();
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
              ? t("posUsers.dialogCreateTitle")
              : t("posUsers.dialogEditTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? t("posUsers.dialogCreateDesc")
              : t("posUsers.dialogEditDesc")}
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
            {!isCreate && selectedUser ? (
              <Field>
                <Label htmlFor="user-id">{t("posUsers.fieldId")}</Label>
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
              <Label htmlFor="FirstName">{t("posUsers.fieldFirstName")}</Label>
              <Input
                id="FirstName"
                name="FirstName"
                required
                maxLength={50}
                placeholder={t("posUsers.fieldFirstNamePlaceholder")}
                defaultValue={selectedUser?.FirstName ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="LastName">{t("posUsers.fieldLastName")}</Label>
              <Input
                id="LastName"
                name="LastName"
                required
                maxLength={50}
                placeholder={t("posUsers.fieldLastNamePlaceholder")}
                defaultValue={selectedUser?.LastName ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Username">{t("posUsers.fieldUsername")}</Label>
              <Input
                id="Username"
                name="Username"
                required
                maxLength={50}
                placeholder={t("posUsers.fieldUsernamePlaceholder")}
                defaultValue={selectedUser?.Username ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="VAT">{t("posUsers.fieldVat")}</Label>
              <Input
                id="VAT"
                name="VAT"
                maxLength={50}
                className="tabular-nums"
                placeholder={t("posUsers.fieldVatPlaceholder")}
                defaultValue={selectedUser?.VAT ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Email">{t("posUsers.fieldEmail")}</Label>
              <Input
                id="Email"
                name="Email"
                type="email"
                maxLength={50}
                placeholder={t("posUsers.fieldEmailPlaceholder")}
                defaultValue={selectedUser?.Email ?? ""}
              />
            </Field>

            <Field>
              <Label htmlFor="Phone">{t("posUsers.fieldPhone")}</Label>
              <Input
                id="Phone"
                name="Phone"
                maxLength={50}
                className="tabular-nums"
                placeholder={t("posUsers.fieldPhonePlaceholder")}
                defaultValue={selectedUser?.Phone ?? ""}
              />
            </Field>

            {isCreate ? (
              <Field>
                <Label htmlFor="initialSecret">
                  {t("posUsers.fieldInitialSecret")}
                </Label>
                <Input
                  id="initialSecret"
                  name="initialSecret"
                  type="password"
                  maxLength={50}
                  autoComplete="new-password"
                  placeholder={t("posUsers.fieldInitialSecretPlaceholder")}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("posUsers.fieldInitialSecretHint")}
                </p>
              </Field>
            ) : null}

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
                    ? t("posUsers.saveCreate")
                    : t("posUsers.saveEdit")}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
