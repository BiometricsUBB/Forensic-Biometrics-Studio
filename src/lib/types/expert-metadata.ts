/**
 * @file Domain types for forensic expert metadata and verification history
 * associated with an analyzed biometric trace.
 */

export const EXPERT_CONFIDENCE_MIN = 1 as const;
export const EXPERT_CONFIDENCE_MAX = 5 as const;
export const EXPERT_NAME_MAX_LENGTH = 120;
export const EXPERT_NOTE_MAX_LENGTH = 1000;

/**
 * Expert confidence rating on a discrete 1-5 scale.
 */
export type ExpertConfidenceLevel = 1 | 2 | 3 | 4 | 5;

export const EXPERT_CONFIDENCE_LEVELS: readonly ExpertConfidenceLevel[] = [
    1, 2, 3, 4, 5,
];

/**
 * Forensic expert metadata describing the analysis of a biometric trace.
 */
export interface ExpertMetadata {
    /** Expert's full name or unique identifier. */
    expertName: string;
    /** Date of analysis in ISO calendar format (YYYY-MM-DD). */
    analysisDate: string;
    /** Expert confidence level on a 1-5 scale. */
    confidenceLevel: ExpertConfidenceLevel;
    /** Free-form forensic analysis note. */
    note: string;
}

/**
 * Snapshot recorded each time an expert saves/verifies trace metadata.
 */
export interface VerificationHistoryEntry {
    /** Unique identifier of the verification entry. */
    id: string;
    /** ISO-8601 UTC timestamp when the verification was recorded. */
    verifiedAt: string;
    /** Expert's full name or identifier at the time of verification. */
    expertName: string;
    /** Analysis date recorded in this verification snapshot (YYYY-MM-DD). */
    analysisDate: string;
    /** Confidence level (1-5) recorded in this verification snapshot. */
    confidenceLevel: ExpertConfidenceLevel;
    /** Analysis note recorded in this verification snapshot. */
    note: string;
}

/**
 * Complete expert metadata and verification history bundle for a single trace.
 */
export interface TraceExpertRecord {
    metadata: ExpertMetadata;
    verificationHistory: VerificationHistoryEntry[];
}

/**
 * Field-level validation error keys for {@link ExpertMetadata}.
 */
export interface ExpertMetadataValidationErrors {
    expertName?: string;
    analysisDate?: string;
    confidenceLevel?: string;
    note?: string;
}

/**
 * Validation outcome returned by the expert metadata business logic layer.
 */
export interface ExpertMetadataValidationResult {
    isValid: boolean;
    errors: ExpertMetadataValidationErrors;
}
