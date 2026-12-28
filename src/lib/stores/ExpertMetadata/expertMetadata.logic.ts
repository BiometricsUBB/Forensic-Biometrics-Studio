/**
 * @file Pure domain logic and validation helpers for forensic expert metadata
 * and verification history. Kept independent from React UI components.
 */

import {
    EXPERT_CONFIDENCE_MAX,
    EXPERT_CONFIDENCE_MIN,
    EXPERT_NAME_MAX_LENGTH,
    EXPERT_NOTE_MAX_LENGTH,
    ExpertConfidenceLevel,
    ExpertMetadata,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    VerificationHistoryEntry,
} from "@/lib/types/expert-metadata";

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Returns today's calendar date formatted as YYYY-MM-DD.
 */
export function getTodayIsoDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Creates a clean default ExpertMetadata object for a newly loaded trace.
 */
export function createDefaultExpertMetadata(): ExpertMetadata {
    return {
        expertName: "",
        analysisDate: getTodayIsoDate(),
        confidenceLevel: 3,
        note: "",
    };
}

/**
 * Type guard verifying that a value is an integer confidence level in the 1-5 range.
 */
export function isValidConfidenceLevel(
    value: unknown
): value is ExpertConfidenceLevel {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= EXPERT_CONFIDENCE_MIN &&
        value <= EXPERT_CONFIDENCE_MAX
    );
}

/**
 * Safely parses and clamps an arbitrary input (e.g. from XML import)
 * into a valid {@link ExpertConfidenceLevel} (1-5).
 */
export function normalizeConfidenceLevel(
    value: unknown,
    fallback: ExpertConfidenceLevel = 3
): ExpertConfidenceLevel {
    const parsed =
        typeof value === "number"
            ? value
            : typeof value === "string" && value.trim() !== ""
              ? Number(value.trim())
              : NaN;

    if (!Number.isFinite(parsed)) {
        return fallback;
    }

    const rounded = Math.round(parsed);
    if (rounded < EXPERT_CONFIDENCE_MIN) return EXPERT_CONFIDENCE_MIN;
    if (rounded > EXPERT_CONFIDENCE_MAX) return EXPERT_CONFIDENCE_MAX;
    return rounded as ExpertConfidenceLevel;
}

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format
 * (e.g. rejects 2026-02-30 or 2026-13-01).
 */
export function isValidIsoDateString(value: string): boolean {
    const match = ISO_DATE_REGEX.exec(value.trim());
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) return false;

    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

/**
 * Validates expert metadata fields and returns i18n error message keys.
 */
export function validateExpertMetadata(
    metadata: Partial<ExpertMetadata>
): ExpertMetadataValidationResult {
    const errors: ExpertMetadataValidationErrors = {};

    const trimmedName = (metadata.expertName ?? "").trim();
    if (trimmedName.length === 0) {
        errors.expertName = "Expert identifier is required";
    } else if (trimmedName.length > EXPERT_NAME_MAX_LENGTH) {
        errors.expertName = "Expert identifier is too long";
    }

    const trimmedDate = (metadata.analysisDate ?? "").trim();
    if (trimmedDate.length === 0) {
        errors.analysisDate = "Analysis date is required";
    } else if (!isValidIsoDateString(trimmedDate)) {
        errors.analysisDate = "Invalid analysis date format";
    }

    if (!isValidConfidenceLevel(metadata.confidenceLevel)) {
        errors.confidenceLevel = "Confidence level must be between 1 and 5";
    }

    const note = metadata.note ?? "";
    if (note.length > EXPERT_NOTE_MAX_LENGTH) {
        errors.note = "Note exceeds maximum length";
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

/**
 * Normalizes and trims expert metadata before persistence or recording in history.
 */
export function sanitizeExpertMetadata(
    metadata: ExpertMetadata
): ExpertMetadata {
    return {
        expertName: metadata.expertName.trim(),
        analysisDate: metadata.analysisDate.trim(),
        confidenceLevel: normalizeConfidenceLevel(metadata.confidenceLevel),
        note: metadata.note.trim(),
    };
}

/**
 * Checks whether the metadata object contains meaningful user-entered information.
 */
export function hasExpertMetadataContent(
    metadata: ExpertMetadata | null | undefined
): boolean {
    if (!metadata) return false;
    return (
        metadata.expertName.trim().length > 0 || metadata.note.trim().length > 0
    );
}

/**
 * Generates a unique ID with a fallback when crypto.randomUUID is unavailable.
 */
function generateEntryId(): string {
    if (
        typeof crypto !== "undefined" &&
        typeof crypto.randomUUID === "function"
    ) {
        return crypto.randomUUID();
    }
    return `ver-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Builds an immutable {@link VerificationHistoryEntry} snapshot from validated metadata.
 */
export function createVerificationHistoryEntry(
    metadata: ExpertMetadata,
    verifiedAt: string = new Date().toISOString(),
    id: string = generateEntryId()
): VerificationHistoryEntry {
    const clean = sanitizeExpertMetadata(metadata);
    return {
        id,
        verifiedAt,
        expertName: clean.expertName,
        analysisDate: clean.analysisDate,
        confidenceLevel: clean.confidenceLevel,
        note: clean.note,
    };
}

/**
 * Safely normalizes a partial verification history entry (e.g. from external XML/JSON).
 * Returns null if the entry has neither an expert name nor a timestamp/note.
 */
export function normalizeVerificationHistoryEntry(
    raw: Partial<VerificationHistoryEntry>,
    fallbackIndex = 0
): VerificationHistoryEntry | null {
    const expertName = (raw.expertName ?? "").trim();
    const note = (raw.note ?? "").trim();
    const verifiedAt = (raw.verifiedAt ?? "").trim();
    const rawDate = (raw.analysisDate ?? "").trim();

    if (!expertName && !note && !verifiedAt && !rawDate) {
        return null;
    }

    const analysisDate = isValidIsoDateString(rawDate)
        ? rawDate
        : getTodayIsoDate();

    return {
        id:
            raw.id && raw.id.trim().length > 0
                ? raw.id.trim()
                : `imported-${fallbackIndex + 1}`,
        verifiedAt: verifiedAt || new Date().toISOString(),
        expertName,
        analysisDate,
        confidenceLevel: normalizeConfidenceLevel(raw.confidenceLevel),
        note,
    };
}
