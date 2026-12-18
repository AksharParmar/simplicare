import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { SCAN_FUNCTION_ID, functions } from "../appwrite";
import { classifyCloudError, type CloudFnError } from "./cloud-errors";

// Mirrors the JSON returned by the `scan-label` Appwrite Function. Every field
// may be null — the function returns nulls (not errors) for anything it can't
// read, so the caller can prefill defensively and fall back to manual entry.
export type ParsedLabel = {
  name: string | null;
  dosage: string | null;
  frequency: "once" | "twice" | "thrice" | "custom" | null;
  customFrequency: string | null;
  timeHHmm: string | null;
  // Every dose time the label implies (HH:mm). May be null/empty; the form
  // falls back to timeHHmm, then to defaults for the frequency.
  times: string[] | null;
  note: string | null;
};

export type ScanResult = { label: ParsedLabel } | { error: CloudFnError };

/**
 * Read a prescription label photo and return structured fields, or why the
 * scan couldn't run (offline, unverified email, rate limit, function error,
 * unparseable response). Any error is the signal to fall back to manual
 * entry — never throws to the UI.
 */
export async function scanLabel(uri: string): Promise<ScanResult> {
  try {
    // Resize + compress before sending: a raw camera JPEG is multi-MB, which is
    // slow to upload and can exceed the execution payload limit. ~1000px wide at
    // 0.6 quality keeps the label legible while landing around 150-400KB.
    const rendered = await ImageManipulator.manipulate(uri).resize({ width: 1000 }).renderAsync();
    const image = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.6,
      base64: true,
    });
    if (!image.base64) return { error: "failed" };

    const execution = await functions.createExecution(
      SCAN_FUNCTION_ID,
      JSON.stringify({ imageBase64: image.base64 }),
      false // synchronous — we want the result inline
    );

    let parsed: ParsedLabel & { _error?: string; reason?: string };
    try {
      parsed = JSON.parse(execution.responseBody || "{}");
    } catch {
      return { error: "failed" };
    }
    if (execution.responseStatusCode >= 400 || parsed._error) {
      return { error: classifyCloudError(execution.responseStatusCode, parsed) };
    }
    return { label: parsed };
  } catch {
    // Network failure, manipulator failure — all collapse to "manual".
    return { error: "failed" };
  }
}
