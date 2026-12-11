"use client";

import {
  pripraviPopisFile,
  type PrimopredajaData,
  type PrimopredajaFormat,
} from "@/features/popis-opreme/functions/popis-opreme-functions-dodxtemplater";

export const handleDownload = async (
  formData: PrimopredajaData,
  format: PrimopredajaFormat = "docx"
): Promise<string> => {
  const result = await pripraviPopisFile(formData, format);
  if (!result.ok) {
    throw new Error(result.error);
  }

  const { outputFileName, base64, mimeType } = result;

  const byteCharacters = atob(base64);
  const byteNumbers = new Array<number>(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);

  const blob = new Blob([byteArray], {
    type:
      mimeType ||
      (format === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
  });

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = outputFileName;
  document.body.appendChild(link);
  link.click();

  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  return outputFileName;
};
