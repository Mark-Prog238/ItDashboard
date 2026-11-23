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

const VRSTE_PRIMOPREDAJE = [
  { label: "Prevzem (izdaja nove opreme)", shortLabel: "Prevzem", value: "P" },
  { label: "Zamenjava (menjava opreme)", shortLabel: "Zamenjava", value: "Z" },
  { label: "Vračilo (vrnitev v skladišče)", shortLabel: "Vračilo", value: "V" },
] as const;

interface PrimopredajaCardProps {
  defaultIssuer?: string;
}

function createEmptyOpremaRow(index = 1): OpremaItem {
  return {
    zapSt: String(index),
    vrstaOpreme: "",
    modelOpreme: "",
    serStOpreme: "",
    oprOpreme: "",
    stanje: "Novo",
  };
}

function showErrorToast(title: string, description: string) {
  // toast.error notification via Base UI toast manager
  toast.add({
    title,
    description,
    type: "error",
  });
}

export default function PrimopredajaCard({
  defaultIssuer,
}: PrimopredajaCardProps) {
  const initialIssuer = defaultIssuer?.trim() || "IT Oddelek";

  const [recepiant, setRecepiant] = useState("");
  const [oddelek, setOddelek] = useState("");
  const [tipPrimopredaje, setTipPrimopredaje] = useState("P");
  const [razlozOpomba, setRazlozOpomba] = useState("");
  const [responsablePerson, setResponsablePerson] = useState(initialIssuer);
  const [date, setDate] = useState<Date | undefined>(() => new Date());

  const [prevzetaOprema, setPrevzetaOprema] = useState<OpremaItem[]>([
    createEmptyOpremaRow(1),
  ]);
  const [vrnjenaOprema, setVrnjenaOprema] = useState<OpremaItem[]>([]);
  const [downloadingFormat, setDownloadingFormat] =
    useState<PrimopredajaFormat | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current !== null) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  // Show returned equipment section if "Zamenjava" (Z) or "Vračilo" (V)
  const prikaziVrnjeno = tipPrimopredaje === "Z" || tipPrimopredaje === "V";

  const selectedVrsta =
    VRSTE_PRIMOPREDAJE.find((item) => item.value === tipPrimopredaje) ??
    VRSTE_PRIMOPREDAJE[0];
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
      : filledPrevzetaCount + filledVrnjenaCount > 0);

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
    setPrevzetaOprema([createEmptyOpremaRow(1)]);
    setVrnjenaOprema([]);
    setDownloadSuccess(false);
  };

  const handleDownloadAction = async (format: PrimopredajaFormat) => {
    const trimmedRecipient = recepiant.trim();
    const trimmedDepartment = oddelek.trim();

    if (!trimmedRecipient) {
      showErrorToast(
        "Manjkajoči podatki",
        "Vnesite ime in priimek prejemnika opreme."
      );
      return;
    }

    if (!trimmedDepartment) {
      showErrorToast(
        "Manjkajoči podatki",
        "Vnesite oddelek ali lokacijo prejemnika."
      );
      return;
    }

    const validPrevzeta = prevzetaOprema
      .filter((item) => item.vrstaOpreme.trim().length > 0)
      .map((item, idx) => ({
        ...item,
        zapSt: String(idx + 1),
        vrstaOpreme: item.vrstaOpreme.trim(),
        modelOpreme: item.modelOpreme.trim(),
        serStOpreme: item.serStOpreme.trim(),
        oprOpreme: item.oprOpreme.trim(),
      }));

    const validVrnjena = prikaziVrnjeno
      ? vrnjenaOprema
          .filter((item) => item.vrstaOpreme.trim().length > 0)
          .map((item, idx) => ({
            ...item,
            zapSt: String(idx + 1),
            vrstaOpreme: item.vrstaOpreme.trim(),
            modelOpreme: item.modelOpreme.trim(),
            serStOpreme: item.serStOpreme.trim(),
            oprOpreme: item.oprOpreme.trim(),
          }))
      : [];

    if (tipPrimopredaje === "P" && validPrevzeta.length === 0) {
      showErrorToast(
        "Prazen seznam opreme",
        "Vnesite vsaj en kos prevzete opreme (polje 'Vrsta opreme' je obvezno)."
      );
      return;
    }

    if (
      prikaziVrnjeno &&
      validPrevzeta.length === 0 &&
      validVrnjena.length === 0
    ) {
      showErrorToast(
        "Prazen seznam opreme",
        "Vnesite vsaj en kos prevzete ali vrnjene opreme."
      );
      return;
    }

    setDownloadingFormat(format);
    setDownloadSuccess(false);

    try {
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

      await handleDownload(payload, format);

      setDownloadSuccess(true);
      toast.add({
        title: "Dokument pripravljen",
        description: `Zapisnik (${format.toUpperCase()}) za ${trimmedRecipient} je bil uspešno prenesen.`,
        type: "success",
      });

      if (successTimerRef.current !== null) {
        clearTimeout(successTimerRef.current);
      }
      successTimerRef.current = setTimeout(() => {
        setDownloadSuccess(false);
        successTimerRef.current = null;
      }, 4000);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Prišlo je do napake pri prenosu dokumenta.";
      showErrorToast("Napaka pri pripravi dokumenta", message);
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <FadeIn className="w-full max-w-5xl mx-auto space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Primopredajni zapisnik delovne opreme"
        description="Pripravi novi dokument primopredaje, vnesi podatke in prenesi uradni zapisnik v PDF ali DOCX formatu."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="text-xs h-9 gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Ponastavi
          </Button>
        }
      />

      {/* Live Document Summary Metrics */}
      <Stagger step={0.05}>
        <KpiGrid>
          <StaggerItem>
            <KpiCard
              title="Vrsta zapisnika"
              value={selectedVrsta.shortLabel}
              description={selectedVrsta.label}
              icon={<FileText />}
              tone="brand"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title="Prevzeta oprema"
              value={filledPrevzetaCount}
              description={`${prevzetaOprema.length} ${prevzetaOprema.length === 1 ? "vrstica v tabeli" : "vrstic v tabeli"}`}
              icon={<ArrowDownLeft />}
              tone="success"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title="Vrnjena oprema"
              value={prikaziVrnjeno ? filledVrnjenaCount : 0}
              description={
                prikaziVrnjeno
                  ? `${vrnjenaOprema.length} ${vrnjenaOprema.length === 1 ? "vrstica v tabeli" : "vrstic v tabeli"}`
                  : "Ni aktivno pri prevzemu"
              }
              icon={<ArrowUpRight />}
              tone={prikaziVrnjeno ? "warning" : "default"}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              title="Status obrazca"
              value={isFormReady ? "Pripravljen" : "Vnos"}
              description={
                isFormReady
                  ? "Obvezna polja so izpolnjena"
                  : "Izpolnite prejemnika, oddelek in opremo"
              }
              icon={<ClipboardCheck />}
              tone={isFormReady ? "success" : "default"}
            />
          </StaggerItem>
        </KpiGrid>
      </Stagger>

      <div className="space-y-6">
        {/* 1. Splošni podatki (Metadata Card) */}
        <Card className="shadow-xs border bg-card">
          <CardHeader className="pb-3 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                  <User className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">
                    1. Podatki o prejemniku in primopredaji
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Osnovni podatki o zaposlenem ter namenu primopredaje.
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Prejemnik */}
            <div className="space-y-1.5">
              <Label htmlFor="recepiant" className="text-xs font-medium">
                Prejemnik (Ime in Priimek){" "}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="recepiant"
                value={recepiant}
                onChange={(e) => setRecepiant(e.target.value)}
                placeholder="Ime in Priimek zaposlenega"
                className="h-9 text-xs"
                required
              />
            </div>

            {/* Oddelek */}
            <div className="space-y-1.5">
              <Label htmlFor="oddelek" className="text-xs font-medium">
                Oddelek / Lokacija <span className="text-destructive">*</span>
              </Label>
              <Input
                id="oddelek"
                value={oddelek}
                onChange={(e) => setOddelek(e.target.value)}
                placeholder="npr. IT, Računovodstvo, Logistika"
                className="h-9 text-xs"
                required
              />
            </div>

            {/* Vrsta Primopredaje */}
            <div className="space-y-1.5">
              <Label htmlFor="tipPrimopredaje" className="text-xs font-medium">
                Vrsta primopredaje <span className="text-destructive">*</span>
              </Label>
              <Select
                value={tipPrimopredaje}
                onValueChange={(val) => setTipPrimopredaje(val ?? "P")}
              >
                <SelectTrigger
                  id="tipPrimopredaje"
                  className="h-9 text-xs w-full"
                >
                  <SelectValue placeholder="Izberi vrsto">
                    {selectedVrstaLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Možnosti</SelectLabel>
                    {VRSTE_PRIMOPREDAJE.map((tip) => (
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

            {/* Datum */}
            <div className="space-y-1.5">
              <Label htmlFor="date" className="text-xs font-medium">
                Datum zapisnika
              </Label>
              <PrimopredajaDatePicker date={date} setDate={setDate} />
            </div>

            {/* Odgovorna oseba (IT) */}
            <div className="space-y-1.5 md:col-span-2">
              <Label
                htmlFor="responsablePerson"
                className="text-xs font-medium"
              >
                Odgovorna oseba IT (izdajatelj)
              </Label>
              <Input
                id="responsablePerson"
                value={responsablePerson}
                onChange={(e) => setResponsablePerson(e.target.value)}
                placeholder="npr. Ime Priimek (IT skrbnik)"
                className="h-9 text-xs"
              />
            </div>

            {/* Opomba */}
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="razlozOpomba" className="text-xs font-medium">
                Razlog / Opomba
              </Label>
              <Textarea
                id="razlozOpomba"
                value={razlozOpomba}
                onChange={(e) => setRazlozOpomba(e.target.value)}
                placeholder="npr. Menjava prenosnika zaradi okvare matične plošče..."
                className="min-h-[36px] h-9 py-2 text-xs resize-none"
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Seznam prevzete opreme Card */}
        <Card className="shadow-xs border bg-card">
          <CardHeader className="pb-3 border-b">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  2. Seznam prevzete opreme
                </CardTitle>
                <CardDescription className="text-xs">
                  Oprema, ki jo zaposleni prevzema v lastno uporabo in
                  odgovornost.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <InlineOpremaTable
              title="Prevzeta oprema"
              description="Vnesi podatke za vsak izdan kos ali prilepi seznam neposredno iz Excela."
              items={prevzetaOprema}
              onChange={setPrevzetaOprema}
            />
          </CardContent>
        </Card>

        {/* 3. Seznam vrnjene opreme Card (animated toggle for Zamenjava or Vračilo) */}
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
                        3. Seznam vrnjene opreme
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Oprema, ki jo zaposleni vrača nazaj v IT oddelek ali
                        skladišče.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  <InlineOpremaTable
                    title="Vrnjena oprema"
                    description="Vnesi opremo, ki jo zaposleni vrača ob zamenjavi ali prekinitvi delovnega razmerja."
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
              Prevzeto:{" "}
              <span className="font-semibold text-foreground font-mono tabular-nums">
                {prevzetaOprema.length}
              </span>{" "}
              {prevzetaOprema.length === 1 ? "kos" : "kosov"}
            </div>
            {prikaziVrnjeno && (
              <>
                <span aria-hidden="true">•</span>
                <div>
                  Vrnjeno:{" "}
                  <span className="font-semibold text-foreground font-mono tabular-nums">
                    {vrnjenaOprema.length}
                  </span>{" "}
                  {vrnjenaOprema.length === 1 ? "kos" : "kosov"}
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
              className="text-xs h-9 gap-1.5 shadow-xs"
            >
              {downloadingFormat === "docx" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              Prenesi DOCX (.docx)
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
                  Generiram PDF...
                </>
              ) : downloadSuccess ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Dokument prenesen!
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Prenesi PDF (.pdf)
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </FadeIn>
  );
}
