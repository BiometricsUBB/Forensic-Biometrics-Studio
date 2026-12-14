/* eslint-disable no-param-reassign */

import {
    CANVAS_ID,
    CanvasMetadata,
} from "@/components/pixi/canvas/hooks/useCanvasContext";
import {
    ExpertMetadata,
    ExpertMetadataValidationErrors,
    ExpertMetadataValidationResult,
    TraceExpertRecord,
    VerificationHistoryEntry,
} from "@/lib/types/expert-metadata";
import {
    _createExpertMetadataStore as createStore,
    createInitialExpertMetadataState,
} from "./ExpertMetadata.store";
import {
    createDefaultExpertMetadata,
    createVerificationHistoryEntry,
    hasExpertMetadataContent,
    isValidIsoDateString,
    normalizeConfidenceLevel,
    normalizeVerificationHistoryEntry,
    sanitizeExpertMetadata,
    validateExpertMetadata,
} from "./expertMetadata.logic";

export interface SaveVerificationResult {
    success: boolean;
    entry?: VerificationHistoryEntry;
    errors: ExpertMetadataValidationErrors;
}

const useLeftStore = createStore(CANVAS_ID.LEFT);
const useRightStore = createStore(CANVAS_ID.RIGHT);

class StoreClass {
    readonly id: CANVAS_ID;

    readonly use: typeof useLeftStore;

    constructor(id: CanvasMetadata["id"]) {
        this.id = id;
        this.use = id === CANVAS_ID.LEFT ? useLeftStore : useRightStore;
    }

    get state() {
        return this.use.getState();
    }

    readonly actions = {
        metadata: {
            updateField: <K extends keyof ExpertMetadata>(
                field: K,
                value: ExpertMetadata[K]
            ) => {
                this.state.set(draft => {
                    switch (field) {
                        case "expertName":
                            draft.metadata.expertName =
                                value as ExpertMetadata["expertName"];
                            break;
                        case "analysisDate":
                            draft.metadata.analysisDate =
                                value as ExpertMetadata["analysisDate"];
                            break;
                        case "confidenceLevel":
                            draft.metadata.confidenceLevel =
                                value as ExpertMetadata["confidenceLevel"];
                            break;
                        case "note":
                            draft.metadata.note =
                                value as ExpertMetadata["note"];
                            break;
                        default:
                            break;
                    }
                    draft.isDirty = true;

                    // Re-validate active validation errors on the fly
                    if (Object.keys(draft.validationErrors).length > 0) {
                        draft.validationErrors = validateExpertMetadata(
                            draft.metadata
                        ).errors;
                    }
                });
            },

            setMetadata: (patch: Partial<ExpertMetadata>) => {
                this.state.set(draft => {
                    draft.metadata = {
                        ...draft.metadata,
                        ...patch,
                    };
                    draft.isDirty = true;
                });
            },

            validate: (): ExpertMetadataValidationResult => {
                const result = validateExpertMetadata(this.state.metadata);
                this.state.set(draft => {
                    draft.validationErrors = result.errors;
                });
                return result;
            },

            saveAndRecordVerification: (
                override?: Partial<ExpertMetadata>
            ): SaveVerificationResult => {
                const candidate: ExpertMetadata = {
                    ...this.state.metadata,
                    ...override,
                };

                const validation = validateExpertMetadata(candidate);
                if (!validation.isValid) {
                    this.state.set(draft => {
                        draft.metadata = candidate;
                        draft.validationErrors = validation.errors;
                    });
                    return {
                        success: false,
                        errors: validation.errors,
                    };
                }

                const clean = sanitizeExpertMetadata(candidate);
                const entry = createVerificationHistoryEntry(clean);

                this.state.set(draft => {
                    draft.metadata = clean;
                    draft.verificationHistory.unshift(entry);
                    draft.validationErrors = {};
                    draft.isDirty = false;
                    draft.lastSavedAt = entry.verifiedAt;
                });

                return {
                    success: true,
                    entry,
                    errors: {},
                };
            },

            clearForm: () => {
                this.state.set(draft => {
                    draft.metadata = createDefaultExpertMetadata();
                    draft.validationErrors = {};
                    draft.isDirty = false;
                });
            },
        },

        history: {
            addEntry: (entry: VerificationHistoryEntry) => {
                const normalized = normalizeVerificationHistoryEntry(entry);
                if (!normalized) return;

                this.state.set(draft => {
                    draft.verificationHistory.unshift(normalized);
                });
            },

            removeEntry: (entryId: string) => {
                this.state.set(draft => {
                    draft.verificationHistory =
                        draft.verificationHistory.filter(
                            item => item.id !== entryId
                        );
                });
            },

            restoreEntry: (entryId: string): boolean => {
                const found = this.state.verificationHistory.find(
                    item => item.id === entryId
                );
                if (!found) return false;

                this.state.set(draft => {
                    draft.metadata = {
                        expertName: found.expertName,
                        analysisDate: found.analysisDate,
                        confidenceLevel: found.confidenceLevel,
                        note: found.note,
                    };
                    draft.validationErrors = {};
                    draft.isDirty = true;
                });
                return true;
            },

            clearHistory: () => {
                this.state.set(draft => {
                    draft.verificationHistory = [];
                });
            },
        },

        record: {
            loadFromImport: (record: Partial<TraceExpertRecord> | null) => {
                if (!record) {
                    this.state.reset();
                    return;
                }

                const defaultMeta = createDefaultExpertMetadata();
                const incomingMeta = record.metadata;
                const normalizedMeta: ExpertMetadata = incomingMeta
                    ? {
                          expertName: (incomingMeta.expertName ?? "").trim(),
                          analysisDate:
                              incomingMeta.analysisDate &&
                              isValidIsoDateString(incomingMeta.analysisDate)
                                  ? incomingMeta.analysisDate.trim()
                                  : defaultMeta.analysisDate,
                          confidenceLevel: normalizeConfidenceLevel(
                              incomingMeta.confidenceLevel,
                              defaultMeta.confidenceLevel
                          ),
                          note: (incomingMeta.note ?? "").trim(),
                      }
                    : defaultMeta;

                const normalizedHistory = (record.verificationHistory ?? [])
                    .map((item, idx) =>
                        normalizeVerificationHistoryEntry(item, idx)
                    )
                    .filter(
                        (item): item is VerificationHistoryEntry =>
                            item !== null
                    );

                this.state.set(draft => {
                    draft.metadata = normalizedMeta;
                    draft.verificationHistory = normalizedHistory;
                    draft.validationErrors = {};
                    draft.isDirty = false;
                    draft.lastSavedAt =
                        normalizedHistory[0]?.verifiedAt ??
                        (hasExpertMetadataContent(normalizedMeta)
                            ? new Date().toISOString()
                            : null);
                });
            },

            getExportRecord: (): TraceExpertRecord | undefined => {
                const { metadata, verificationHistory, lastSavedAt } =
                    this.state;
                const hasData =
                    hasExpertMetadataContent(metadata) ||
                    verificationHistory.length > 0 ||
                    lastSavedAt !== null;

                if (!hasData) {
                    return undefined;
                }

                return {
                    metadata: sanitizeExpertMetadata(metadata),
                    verificationHistory: verificationHistory.map(entry => ({
                        ...entry,
                    })),
                };
            },

            reset: () => {
                this.state.set(draft => {
                    const initial = createInitialExpertMetadataState();
                    draft.metadata = initial.metadata;
                    draft.verificationHistory = initial.verificationHistory;
                    draft.validationErrors = initial.validationErrors;
                    draft.isDirty = initial.isDirty;
                    draft.lastSavedAt = initial.lastSavedAt;
                });
            },
        },
    };
}

const LeftStore = new StoreClass(CANVAS_ID.LEFT);
const RightStore = new StoreClass(CANVAS_ID.RIGHT);

export const Store = (id: CanvasMetadata["id"]) => {
    switch (id) {
        case CANVAS_ID.LEFT:
            return LeftStore;
        case CANVAS_ID.RIGHT:
            return RightStore;
        default:
            throw new Error(id satisfies never);
    }
};

export { Store as ExpertMetadataStore };
export { StoreClass as ExpertMetadataStoreClass };
