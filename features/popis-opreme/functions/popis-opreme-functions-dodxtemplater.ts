"use server";

import fs from "fs/promises";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { pathToFileURL } from "url";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { z } from "zod";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { logAudit } from "@/lib/audit";
import { getServerT } from "@/lib/i18n/server";
import { createChildLogger } from "@/lib/logger";

const execFileAsync = promisify(execFile);
const log = createChildLogger("primopredaja:export");

export interface OpremaItemData {
  zapSt: string;
  vrstaOpreme: string;
  modelOpreme: string;
  serStOpreme: string;
  oprOpreme: string;
  stanje: string;
  zapS?: string;
}

export interface PrimopredajaData {
  recepiant: string;
  oddelek: string;
  vrstaPrimopredaje: string;
  razlozOpomba?: string;
  responsablePerson?: string;
  date?: string;
  pOprema: OpremaItemData[];
  vOprema?: OpremaItemData[];
}

export type PrimopredajaFormat = "docx" | "pdf";

export type GeneratePrimopredajaResult =
  | {
      ok: true;
      outputFileName: string;
      base64: string;
      mimeType: string;
    }
  | {
      ok: false;
      error: string;
    };

const opremaItemSchema = z.object({
  zapSt: z.string().trim().max(16).optional().default(""),
  vrstaOpreme: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Vrsta opreme je obvezna.")
    .max(120, "Vrsta opreme je predolga."),
  modelOpreme: z.string().trim().toUpperCase().max(150).optional().default(""),
  serStOpreme: z.string().trim().toUpperCase().max(120).optional().default(""),
  oprOpreme: z.string().trim().toUpperCase().max(120).optional().default(""),
  stanje: z.string().trim().toUpperCase().min(1).max(40).default("NOVO"),
  zapS: z.string().trim().max(16).optional(),
});

const primopredajaSchema = z
  .object({
    recepiant: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Prejemnik (Ime in Priimek) je obvezen.")
      .max(120, "Ime prejemnika je predolgo."),
    oddelek: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Oddelek / lokacija je obvezen podatek.")
      .max(120, "Ime oddelka je predolgo."),
    vrstaPrimopredaje: z
      .string()
      .toUpperCase()
      .trim()
      .min(1, "Vrsta primopredaje je obvezna.")
      .max(32),
    razlozOpomba: z
      .string()
      .trim()
      .toUpperCase()
      .max(1000)
      .optional()
      .default(""),
    responsablePerson: z
      .string()
      .trim()
      .toUpperCase()
      .max(120)
      .optional()
      .default(""),
    date: z.string().trim().max(40).optional(),
    pOprema: z
      .array(opremaItemSchema)
      .max(100, "Seznam prevzete opreme lahko vsebuje največ 100 vrstic."),
    vOprema: z
      .array(opremaItemSchema)
      .max(100, "Seznam vrnjene opreme lahko vsebuje največ 100 vrstic.")
      .optional()
      .default([]),
  })
  .superRefine((val, ctx) => {
    const vrstaCode = fileNamePrefix(val.vrstaPrimopredaje);
    const prevzetaCount = val.pOprema.length;
    const vrnjenaCount = val.vOprema?.length ?? 0;

    if (vrstaCode === "P" && prevzetaCount < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pOprema"],
        message: "Dodajte vsaj en kos prevzete opreme.",
      });
    } else if (prevzetaCount + vrnjenaCount < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pOprema"],
        message: "Dodajte vsaj en kos opreme na zapisnik.",
      });
    }
  });

const formatSchema = z.enum(["docx", "pdf"]);

function fileNamePrefix(type: string): string {
  switch (type.trim().toUpperCase()) {
    case "P":
    case "PREVZEM":
      return "P";
    case "V":
    case "VRACILO":
    case "VRAČILO":
      return "V";
    case "Z":
    case "ZAMENJAVA":
    case "MENJAVA":
      return "Z";
    default:
      return "DOC";
  }
}

function formatVrstaName(type: string): string {
  switch (type.trim().toUpperCase()) {
    case "P":
    case "PREVZEM":
      return "Prevzem";
    case "Z":
    case "ZAMENJAVA":
    case "MENJAVA":
      return "Menjava";
    case "V":
    case "VRAČILO":
    case "VRACILO":
      return "Vračilo";
    default:
      return "Prevzem";
  }
}

function sanitizeFilenameSegment(
  raw: string,
  fallback: string,
  maxLength = 60,
): string {
  const cleaned = path
    .basename(raw.replace(/\\/g, "/"))
    .replace(/\.\.+/g, "")
    .replace(/[\x00-\x1f\x7f/\\?%*:|"<>]/g, "")
    .replace(/^\.+|\.+$/g, "")
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
}

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function getSofficeCandidates(): string[] {
  if (process.env.LIBREOFFICE_PATH) {
    return [process.env.LIBREOFFICE_PATH];
  }
  if (process.platform === "win32") {
    return [
      "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
      "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
      "soffice.exe",
      "libreoffice.exe",
    ];
  }
  return ["libreoffice", "soffice", "/usr/bin/libreoffice", "/usr/bin/soffice"];
}

async function convertDocxToPdfWithLibreOffice(
  docxBuffer: Buffer,
): Promise<Buffer> {
  const candidates = getSofficeCandidates();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "libreoffice-"));
  const tempProfileDir = path.join(tempDir, "profile");
  const tempDocx = path.join(tempDir, "document.docx");
  const tempPdf = path.join(tempDir, "document.pdf");

  try {
    await fs.mkdir(tempProfileDir, { recursive: true });
    await fs.writeFile(tempDocx, docxBuffer);

    const userInstallationArg = `-env:UserInstallation=${pathToFileURL(tempProfileDir).href}`;
    let converted = false;
    let lastError: unknown = null;

    for (const bin of candidates) {
      try {
        await execFileAsync(
          bin,
          [
            userInstallationArg,
            "--norestore",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            tempDir,
            tempDocx,
          ],
          {
            timeout: 30_000,
            maxBuffer: 10 * 1024 * 1024,
            windowsHide: true,
          },
        );
        converted = true;
        break;
      } catch (err: unknown) {
        lastError = err;
        if (getErrorCode(err) !== "ENOENT") {
          break;
        }
      }
    }

    if (!converted) {
      log.error(
        { err: lastError, candidates },
        "LibreOffice PDF conversion failed",
      );
      if (getErrorCode(lastError) === "ENOENT") {
        throw new Error(
          "LibreOffice (libreoffice/soffice) ni bil najden v sistemu za pretvorbo v PDF.",
        );
      }
      throw new Error("Pretvorba dokumenta v PDF ni uspela.");
    }

    return await fs.readFile(tempPdf);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export const pripraviPopisFile = async (
  customData: PrimopredajaData,
  format: PrimopredajaFormat = "docx",
): Promise<GeneratePrimopredajaResult> => {
  const t = await getServerT();
  const authz = await requireAuthorized(
    "PRIMOPREDAJA_VIEW",
    "primopredaja_generate",
    "primopredaja",
  );
  if (!authz.ok) {
    return { ok: false, error: authz.error };
  }

  const parsedFormat = formatSchema.safeParse(format);
  if (!parsedFormat.success) {
    await logAudit({
      userId: authz.session.user.id,
      userEmail: authz.session.user.email,
      action: "primopredaja_generate",
      resourceType: "primopredaja",
      status: "failure",
      details: { reason: "invalid_format", format: String(format) },
    });
    return { ok: false, error: t("primopredaja.server.invalidFormat") };
  }

  const parsedData = primopredajaSchema.safeParse(customData);
  if (!parsedData.success) {
    const firstIssue =
      parsedData.error.issues[0]?.message ?? t("primopredaja.server.invalidPayload");
    log.warn(
      {
        userId: authz.session.user.id,
        issues: parsedData.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      "Primopredaja payload validation failed",
    );
    await logAudit({
      userId: authz.session.user.id,
      userEmail: authz.session.user.email,
      action: "primopredaja_generate",
      resourceType: "primopredaja",
      status: "failure",
      details: {
        reason: "validation_failed",
        format: parsedFormat.data,
        error: firstIssue,
      },
    });
    return { ok: false, error: firstIssue };
  }

  const data = parsedData.data;

  try {
    const templatePath = path.join(process.cwd(), "file.docx");
    const content = await fs.readFile(templatePath);

    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    const vrstaRaw = data.vrstaPrimopredaje.trim().toUpperCase();
    const vrstaWord = formatVrstaName(vrstaRaw);
    const isPrevzem =
      vrstaRaw.toUpperCase() === "P" || vrstaWord.toUpperCase() === "PREVZEM";
    const prikaziVrnjeno = !isPrevzem && (data.vOprema?.length ?? 0) > 0;

    const primaryEquipmentList =
      data.pOprema.length > 0 ? data.pOprema : (data.vOprema ?? []);
    const opremaNames = primaryEquipmentList
      .map((oprema) => {
        const typePart = oprema.vrstaOpreme || "Oprema";
        const idPart = oprema.oprOpreme || oprema.serStOpreme;
        return idPart ? `${typePart}-${idPart}` : typePart;
      })
      .join("_");

    const prefix = fileNamePrefix(vrstaRaw);
    const safeRecipient = sanitizeFilenameSegment(data.recepiant, "Neznan", 60);
    const safeOprema = sanitizeFilenameSegment(opremaNames, "", 50);
    const baseName = `${prefix}-${safeRecipient}${safeOprema ? `-${safeOprema}` : ""}`;

    const mappedVOprema = (data.vOprema ?? []).map((item, idx) => ({
      ...item,
      zapSt: item.zapSt || String(idx + 1),
      zapS: item.zapSt || String(idx + 1),
    }));

    const mappedPOprema = data.pOprema.map((item, idx) => ({
      ...item,
      zapSt: item.zapSt || String(idx + 1),
    }));

    const issuerName =
      data.responsablePerson?.trim() ||
      authz.session.user.name?.trim() ||
      "IT Oddelek";

    doc.render({
      recepiant: data.recepiant,
      oddelek: data.oddelek,
      vrstaPrimopredaje: vrstaWord,
      razlozOpomba: data.razlozOpomba || "/",
      responsablePerson: issuerName,
      date: data.date || new Date().toLocaleDateString("sl-SI"),
      prikaziVrnjeno,
      pOprema: mappedPOprema,
      vOprema: prikaziVrnjeno ? mappedVOprema : [],
      zapIzj: prikaziVrnjeno ? "4" : "3",
    });

    const docxBuf = doc.getZip().generate({
      type: "nodebuffer",
      compression: "DEFLATE",
    });

    if (parsedFormat.data === "docx") {
      const outputFileName = `${baseName}.docx`;
      await logAudit({
        userId: authz.session.user.id,
        userEmail: authz.session.user.email,
        action: "primopredaja_generate",
        resourceType: "primopredaja",
        status: "success",
        details: {
          format: "docx",
          vrstaPrimopredaje: vrstaWord,
          recipient: data.recepiant,
          department: data.oddelek,
          prevzetaCount: mappedPOprema.length,
          vrnjenaCount: prikaziVrnjeno ? mappedVOprema.length : 0,
          outputFileName,
        },
      });
      log.info(
        {
          userId: authz.session.user.id,
          format: "docx",
          outputFileName,
        },
        "Generated Primopredaja DOCX document",
      );
      return {
        ok: true,
        outputFileName,
        base64: docxBuf.toString("base64"),
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      };
    }

    const pdfBuf = await convertDocxToPdfWithLibreOffice(docxBuf);
    const outputFileName = `${baseName}.pdf`;

    await logAudit({
      userId: authz.session.user.id,
      userEmail: authz.session.user.email,
      action: "primopredaja_generate",
      resourceType: "primopredaja",
      status: "success",
      details: {
        format: "pdf",
        vrstaPrimopredaje: vrstaWord,
        recipient: data.recepiant,
        department: data.oddelek,
        prevzetaCount: mappedPOprema.length,
        vrnjenaCount: prikaziVrnjeno ? mappedVOprema.length : 0,
        outputFileName,
      },
    });
    log.info(
      {
        userId: authz.session.user.id,
        format: "pdf",
        outputFileName,
      },
      "Generated Primopredaja PDF document",
    );

    return {
      ok: true,
      outputFileName,
      base64: pdfBuf.toString("base64"),
      mimeType: "application/pdf",
    };
  } catch (err: unknown) {
    log.error(
      { err, userId: authz.session.user.id, format: parsedFormat.data },
      "Primopredaja document generation error",
    );
    await logAudit({
      userId: authz.session.user.id,
      userEmail: authz.session.user.email,
      action: "primopredaja_generate",
      resourceType: "primopredaja",
      status: "error",
      details: {
        format: parsedFormat.data,
        reason: getErrorMessage(err),
      },
    });
    return {
      ok: false,
      error:
        err instanceof Error && err.message.includes("LibreOffice")
          ? t("primopredaja.server.pdfConversionFailed")
          : getErrorCode(err) === "ENOENT"
            ? t("primopredaja.server.missingTemplate")
            : t("primopredaja.server.generationError"),
    };
  }
};
