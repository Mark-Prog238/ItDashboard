"use client";

import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/layout/page-header";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import {
  EASE_OUT,
  FadeIn,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { toast } from "@/components/ui/toast";
import { PrimopredajaDatePicker } from "@/features/popis-opreme/components/primopredaja-date-picker";
import {
  InlineOpremaTable,
  type OpremaItem,
} from "@/features/popis-opreme/components/prevzem-table/primopredaja-prevzem-table";
import { handleDownload } from "@/features/popis-opreme/functions/popis-opreme-function-download-client";
import type {
  PrimopredajaData,
  PrimopredajaFormat,
} from "@/features/popis-opreme/functions/popis-opreme-functions-dodxtemplater";
import { useLocale } from "@/lib/i18n/client";
import { pluralSl } from "@/lib/i18n/config";
import {
  FileDown,
  FileText,
  RotateCcw,
  User,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  ClipboardCheck,
} from "lucide-react";

interface PrimopredajaCardProps {
  defaultIssuer?: string;
}

function createEmptyOpremaRow(index = 1, rowKey = "init-row-1"): OpremaItem {
  return {
    rowKey,
    zapSt: String(index),
    vrstaOpreme: "",
    modelOpreme: "",
    serStOpreme: "",
    oprOpreme: "",
    stanje: "Novo",
  };
}

function showErrorToast(title: string, description: string) {
  toast.add({
    title,
    description,
    type: "error",
  });
}

export default function PrimopredajaCard({
  defaultIssuer,
}: PrimopredajaCardProps) {
  const { locale, t } = useLocale();
  const initialIssuer = defaultIssuer?.trim() || "IT Oddelek";

  const [recepiant, setRecepiant] = useState("");
  const [oddelek, setOddelek] = useState("");
  const [tipPrimopredaje, setTipPrimopredaje] = useState("P");
  const [razlozOpomba, setRazlozOpomba] = useState("");
  const [responsablePerson, setResponsablePerson] = useState(initialIssuer);
  const [date, setDate] = useState<Date | undefined>(() => new Date());

  const [prevzetaOprema, setPrevzetaOprema] = useState<OpremaItem[]>([
    createEmptyOpremaRow(1, "init-prevzeta-1"),
  ]);
  const [vrnjenaOprema, setVrnjenaOprema] = useState<OpremaItem[]>([]);
  const [downloadingFormat, setDownloadingFormat] =
    useState<PrimopredajaFormat | null>(null);
  const [lastDownloadedFormat, setLastDownloadedFormat] =
    useState<PrimopredajaFormat | null>(null);

  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current !== null) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const vrstePrimopredaje = [
    {
      label: t("primopredaja.types.P"),
      shortLabel: t("primopredaja.types.PShort"),
      value: "P",
    },
    {
      label: t("primopredaja.types.Z"),
      shortLabel: t("primopredaja.types.ZShort"),
      value: "Z",
    },
    {
      label: t("primopredaja.types.V"),
      shortLabel: t("primopredaja.types.VShort"),
      value: "V",
    },
  ] as const;

  const prikaziVrnjeno = tipPrimopredaje === "Z" || tipPrimopredaje === "V";

  const selectedVrsta =
    vrstePrimopredaje.find((item) => item.value === tipPrimopredaje) ??
    vrstePrimopredaje[0];
  const selectedVrstaLabel = selectedVrsta.label;

  const filledPrevzetaCount = prevzetaOprema.filter(
    (item) => item.vrstaOpreme.trim().length > 0
  ).length;
  const filledVrnjenaCount = prikaziVrnjeno
    ? vrnjenaOprema.filter((item) => item.vrstaOpreme.trim().length > 0).length
    : 0;
  const isFormReady =
    recepiant.trim().length > 0 &&
    oddelek.trim().length > 0 &&
    (tipPrimopredaje === "P"
      ? filledPrevzetaCount > 0
      : tipPrimopredaje === "V"
        ? filledVrnjenaCount > 0
        : filledPrevzetaCount > 0 && filledVrnjenaCount > 0);

  const formatPieceUnit = (n: number) =>
    locale === "sl"
      ? pluralSl(n, ["kos", "kosa", "kosi", "kosov"])
      : n === 1
        ? "item"
        : "items";

  const handleReset = () => {
    if (successTimerRef.current !== null) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    setRecepiant("");
    setOddelek("");
    setTipPrimopredaje("P");
    setRazlozOpomba("");
    setResponsablePerson(initialIssuer);
    setDate(new Date());
    setPrevzetaOprema([createEmptyOpremaRow(1, `reset-prevzeta-${Date.now()}`)]);
    setVrnjenaOprema([]);
    setLastDownloadedFormat(null);
  };

  const handleDownloadAction = async (format: PrimopredajaFormat) => {
    const trimmedRecipient = recepiant.trim();
    const trimmedDepartment = oddelek.trim();

    if (!trimmedRecipient) {
      showErrorToast(
        t("primopredaja.validationMissingTitle"),
        t("primopredaja.validationRecipientRequired")
      );
      return;
    }

    if (!trimmedDepartment) {
      showErrorToast(
        t("primopredaja.validationMissingTitle"),
        t("primopredaja.validationDepartmentRequired")
      );
      return;
    }

    const validPrevzeta = prevzetaOprema
      .filter((item) => item.vrstaOpreme.trim().length > 0)
      .map((item, idx) => ({
        zapSt: String(idx + 1),
        vrstaOpreme: item.vrstaOpreme.trim(),
        modelOpreme: item.modelOpreme.trim(),
        serStOpreme: item.serStOpreme.trim(),
        oprOpreme: item.oprOpreme.trim(),
        stanje: item.stanje,
      }));

    const validVrnjena = prikaziVrnjeno
      ? vrnjenaOprema
          .filter((item) => item.vrstaOpreme.trim().length > 0)
          .map((item, idx) => ({
            zapSt: String(idx + 1),
            vrstaOpreme: item.vrstaOpreme.trim(),
            modelOpreme: item.modelOpreme.trim(),
            serStOpreme: item.serStOpreme.trim(),
            oprOpreme: item.oprOpreme.trim(),
            stanje: item.stanje,
          }))
      : [];

    if (tipPrimopredaje === "P" && validPrevzeta.length === 0) {
      showErrorToast(
        t("primopredaja.validationMissingTitle"),
        t("primopredaja.validationReceivedRequired")
      );
      return;
    }

    if (tipPrimopredaje === "V" && validVrnjena.length === 0) {
      showErrorToast(
        t("primopredaja.validationMissingTitle"),
        t("primopredaja.validationReturnedRequired")
      );
      return;
    }

    if (
      tipPrimopredaje === "Z" &&
      (validPrevzeta.length === 0 || validVrnjena.length === 0)
    ) {
      showErrorToast(
        t("primopredaja.validationMissingTitle"),
        t("primopredaja.validationExchangeRequired")
      );
      return;
    }

    setDownloadingFormat(format);
    setLastDownloadedFormat(null);

    try {
      // Keep date format Slovenian for file.docx protocol template
      const formattedDate = (date ?? new Date()).toLocaleDateString("sl-SI");

      const payload: PrimopredajaData = {
        recepiant: trimmedRecipient,
        oddelek: trimmedDepartment,
        vrstaPrimopredaje: tipPrimopredaje,
        razlozOpomba: razlozOpomba.trim(),
        responsablePerson: responsablePerson.trim() || initialIssuer,
        date: formattedDate,
        pOprema: validPrevzeta,
        vOprema: prikaziVrnjeno ? validVrnjena : [],
      };

      const outputFileName = await handleDownload(payload, format);

      setLastDownloadedFormat(format);
      toast.add({
        title: t("primopredaja.downloadStartedTitle"),
        description: t("primopredaja.downloadStartedDesc", {
          filename: outputFileName,
        }),
        type: "success",
      });

      if (successTimerRef.current !== null) {
        clearTimeout(successTimerRef.current);
      }
      successTimerRef.current = setTimeout(() => {
        setLastDownloadedFormat(null);
        successTimerRef.current = null;
      }, 4000);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : t("primopredaja.server.generationError");
      showErrorToast(t("primopredaja.downloadFailedTitle"), message);
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <FadeIn className="w-full max-w-5xl mx-auto space-y-6">
      <PageHeader
        eyebrow={t("primopredaja.eyebrow")}
        title={t("primopredaja.pageTitle")}
        description={t("primopredaja.pageDesc")}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="text-xs h-9 gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("common.reset")}
          </Button>
        }
      />

      {/* Live Document Summary Metrics */}
      <Stagger step={0.05}>
        <KpiGrid>
          <StaggerItem>
            <KpiCard
              title={t("primopredaja.kpiProtocolType")}
              value={selectedVrsta.shortLabel}
              description={selectedVrsta.label}
              icon={<FileText />}
              tone="brand"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title={t("primopredaja.kpiReceived")}
              value={filledPrevzetaCount}
              description={t("primopredaja.rowsInTableCount", {
                count: prevzetaOprema.length,
              })}
              icon={<ArrowDownLeft />}
              tone="success"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title={t("primopredaja.kpiReturned")}
              value={prikaziVrnjeno ? filledVrnjenaCount : 0}
              description={
                prikaziVrnjeno
                  ? t("primopredaja.rowsInTableCount", {
                      count: vrnjenaOprema.length,
                    })
                  : t("primopredaja.notActiveForIssue")
              }
              icon={<ArrowUpRight />}
              tone={prikaziVrnjeno ? "warning" : "default"}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title={t("primopredaja.statusLabel")}
              value={
                isFormReady
                  ? t("primopredaja.statusReady")
                  : t("primopredaja.statusDraft")
              }
              description={
                isFormReady
                  ? t("primopredaja.statusReadyDesc")
                  : t("primopredaja.statusDraftDesc")
              }
              icon={<ClipboardCheck />}
              tone={isFormReady ? "success" : "default"}
            />
          </StaggerItem>
        </KpiGrid>
      </Stagger>

      <div className="space-y-6">
        {/* 1. General Details Card */}
        <Card className="shadow-xs border bg-card">
          <CardHeader className="pb-3 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                  <User className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">
                    {t("primopredaja.sectionGeneralTitle")}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {t("primopredaja.sectionGeneralDesc")}
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="recepiant" className="text-xs font-medium">
                {t("primopredaja.recipientLabel")}
              </Label>
              <Input
                id="recepiant"
                value={recepiant}
                onChange={(e) => setRecepiant(e.target.value)}
                placeholder={t("primopredaja.recipientPlaceholder")}
                className="h-9 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="oddelek" className="text-xs font-medium">
                {t("primopredaja.departmentLabel")}
              </Label>
              <Input
                id="oddelek"
                value={oddelek}
                onChange={(e) => setOddelek(e.target.value)}
                placeholder={t("primopredaja.departmentPlaceholder")}
                className="h-9 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tipPrimopredaje" className="text-xs font-medium">
                {t("primopredaja.typeLabel")}
              </Label>
              <Select
                value={tipPrimopredaje}
                onValueChange={(val) => setTipPrimopredaje(val ?? "P")}
              >
                <SelectTrigger
                  id="tipPrimopredaje"
                  className="h-9 text-xs w-full"
                >
                  <SelectValue placeholder={t("primopredaja.typeLabel")}>
                    {selectedVrstaLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>{t("primopredaja.kpiProtocolType")}</SelectLabel>
                    {vrstePrimopredaje.map((tip) => (
                      <SelectItem
                        key={tip.value}
                        value={tip.value}
                        className="text-xs"
                      >
                        {tip.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="date" className="text-xs font-medium">
                {t("primopredaja.dateLabel")}
              </Label>
              <PrimopredajaDatePicker
                id="date"
                date={date}
                setDate={setDate}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label
                htmlFor="responsablePerson"
                className="text-xs font-medium"
              >
                {t("primopredaja.issuerLabel")}
              </Label>
              <Input
                id="responsablePerson"
                value={responsablePerson}
                onChange={(e) => setResponsablePerson(e.target.value)}
                placeholder={t("primopredaja.issuerPlaceholder")}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="razlozOpomba" className="text-xs font-medium">
                {t("primopredaja.notesLabel")}
              </Label>
              <Textarea
                id="razlozOpomba"
                value={razlozOpomba}
                onChange={(e) => setRazlozOpomba(e.target.value)}
                placeholder={t("primopredaja.notesPlaceholder")}
                className="min-h-[36px] h-9 py-2 text-xs resize-none"
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Received Equipment Card */}
        <Card className="shadow-xs border bg-card">
          <CardHeader className="pb-3 border-b">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  {t("primopredaja.receivedTitle")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t("primopredaja.receivedDesc")}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <InlineOpremaTable
              title={t("primopredaja.receivedTitle")}
              description={t("primopredaja.receivedDesc")}
              items={prevzetaOprema}
              onChange={setPrevzetaOprema}
            />
          </CardContent>
        </Card>

        {/* 3. Returned Equipment Card */}
        <AnimatePresence initial={false}>
          {prikaziVrnjeno && (
            <motion.div
              key="vrnjena-oprema-section"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: EASE_OUT }}
            >
              <Card className="shadow-xs border border-amber-500/30 bg-card">
                <CardHeader className="pb-3 border-b bg-amber-500/5">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <CardTitle className="text-base font-semibold">
                        {t("primopredaja.returnedTitle")}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {t("primopredaja.returnedDesc")}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  <InlineOpremaTable
                    title={t("primopredaja.returnedTitle")}
                    description={t("primopredaja.returnedDesc")}
                    items={vrnjenaOprema}
                    onChange={setVrnjenaOprema}
                  />
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Action Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border bg-card shadow-xs">
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <div>
              {t("primopredaja.kpiReceived")}:{" "}
              <span className="font-semibold text-foreground font-mono tabular-nums">
                {filledPrevzetaCount}
              </span>{" "}
              {formatPieceUnit(filledPrevzetaCount)}
            </div>
            {prikaziVrnjeno && (
              <>
                <span aria-hidden="true">•</span>
                <div>
                  {t("primopredaja.kpiReturned")}:{" "}
                  <span className="font-semibold text-foreground font-mono tabular-nums">
                    {filledVrnjenaCount}
                  </span>{" "}
                  {formatPieceUnit(filledVrnjenaCount)}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDownloadAction("docx")}
              disabled={downloadingFormat !== null}
              className="text-xs h-9 gap-1.5 shadow-xs min-w-[160px]"
            >
              {downloadingFormat === "docx" ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  {t("primopredaja.generatingDocx")}
                </>
              ) : lastDownloadedFormat === "docx" ? (
                <>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-500"
                    aria-hidden="true"
                  />
                  {t("primopredaja.downloadedSuccess")}
                </>
              ) : (
                <>
                  <FileDown
                    className="h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {t("primopredaja.downloadDocx")}
                </>
              )}
            </Button>
            <Button
              type="button"
              onClick={() => handleDownloadAction("pdf")}
              disabled={downloadingFormat !== null}
              className="text-xs h-9 gap-1.5 shadow-xs min-w-[160px]"
            >
              {downloadingFormat === "pdf" ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  {t("primopredaja.generatingPdf")}
                </>
              ) : lastDownloadedFormat === "pdf" ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t("primopredaja.downloadedSuccess")}
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {t("primopredaja.downloadPdf")}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </FadeIn>
  );
}
