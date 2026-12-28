import "jest";
import { CANVAS_ID } from "@/components/pixi/canvas/hooks/useCanvasContext";
import {
    ExpertMetadataStore,
    isValidIsoDateString,
    normalizeConfidenceLevel,
    validateExpertMetadata,
} from "@/lib/stores/ExpertMetadata";
import {
    EXPERT_NOTE_MAX_LENGTH,
    ExpertConfidenceLevel,
} from "@/lib/types/expert-metadata";

const SAMPLE_ANALYSIS_DATE = "2026-12-14";
const IMPORTED_EXPERT_NAME = "Imported Expert";

describe("ExpertMetadata business logic & validation", () => {
    it("validates well-formed expert metadata", () => {
        const result = validateExpertMetadata({
            expertName: "Dr. Jan Kowalski",
            analysisDate: SAMPLE_ANALYSIS_DATE,
            confidenceLevel: 4,
            note: "Consistent ridge bifurcation pattern",
        });

        expect(result.isValid).toBe(true);
        expect(result.errors).toEqual({});
    });

    it("rejects empty expert name, invalid calendar dates, out-of-range confidence, and overly long notes", () => {
        const result = validateExpertMetadata({
            expertName: "   ",
            analysisDate: "2026-02-30",
            confidenceLevel: 6 as unknown as ExpertConfidenceLevel,
            note: "x".repeat(EXPERT_NOTE_MAX_LENGTH + 1),
        });

        expect(result.isValid).toBe(false);
        expect(result.errors.expertName).toBe("Expert identifier is required");
        expect(result.errors.analysisDate).toBe("Invalid analysis date format");
        expect(result.errors.confidenceLevel).toBe(
            "Confidence level must be between 1 and 5"
        );
        expect(result.errors.note).toBe("Note exceeds maximum length");
    });

    it("correctly validates leap-year and non-leap-year ISO calendar dates", () => {
        expect(isValidIsoDateString("2024-02-29")).toBe(true);
        expect(isValidIsoDateString("2026-02-29")).toBe(false);
        expect(isValidIsoDateString("2026-13-01")).toBe(false);
        expect(isValidIsoDateString("14-12-2026")).toBe(false);
    });

    it("clamps and normalizes arbitrary confidence level values into [1, 5]", () => {
        expect(normalizeConfidenceLevel(0)).toBe(1);
        expect(normalizeConfidenceLevel(10)).toBe(5);
        expect(normalizeConfidenceLevel("4")).toBe(4);
        expect(normalizeConfidenceLevel("invalid", 2)).toBe(2);
    });
});

describe("ExpertMetadataStore state management", () => {
    beforeEach(() => {
        ExpertMetadataStore(CANVAS_ID.LEFT).actions.record.reset();
        ExpertMetadataStore(CANVAS_ID.RIGHT).actions.record.reset();
    });

    it("updates fields independently per canvas and records verification history on save", () => {
        const leftStore = ExpertMetadataStore(CANVAS_ID.LEFT);
        const rightStore = ExpertMetadataStore(CANVAS_ID.RIGHT);

        leftStore.actions.metadata.updateField("expertName", "  Anna Nowak  ");
        leftStore.actions.metadata.updateField(
            "analysisDate",
            SAMPLE_ANALYSIS_DATE
        );
        leftStore.actions.metadata.updateField("confidenceLevel", 5);
        leftStore.actions.metadata.updateField("note", "  High clarity trace ");

        expect(leftStore.state.isDirty).toBe(true);
        expect(rightStore.state.metadata.expertName).toBe("");

        const saveResult =
            leftStore.actions.metadata.saveAndRecordVerification();
        expect(saveResult.success).toBe(true);
        expect(saveResult.entry).toBeDefined();
        expect(leftStore.state.isDirty).toBe(false);
        expect(leftStore.state.metadata.expertName).toBe("Anna Nowak");
        expect(leftStore.state.metadata.note).toBe("High clarity trace");
        expect(leftStore.state.verificationHistory).toHaveLength(1);
        expect(leftStore.state.verificationHistory[0]?.confidenceLevel).toBe(5);
    });

    it("prevents saving invalid metadata and exposes field errors", () => {
        const store = ExpertMetadataStore(CANVAS_ID.LEFT);
        store.actions.metadata.updateField("expertName", "");

        const result = store.actions.metadata.saveAndRecordVerification();
        expect(result.success).toBe(false);
        expect(result.errors.expertName).toBe("Expert identifier is required");
        expect(store.state.verificationHistory).toHaveLength(0);
    });

    it("supports restoring and removing verification history entries", () => {
        const store = ExpertMetadataStore(CANVAS_ID.LEFT);

        const first = store.actions.metadata.saveAndRecordVerification({
            expertName: "Expert A",
            analysisDate: "2026-12-10",
            confidenceLevel: 2,
            note: "Preliminary check",
        });
        store.actions.metadata.saveAndRecordVerification({
            expertName: "Expert B",
            analysisDate: SAMPLE_ANALYSIS_DATE,
            confidenceLevel: 5,
            note: "Final confirmation",
        });

        expect(store.state.verificationHistory).toHaveLength(2);
        const restored = store.actions.history.restoreEntry(first.entry!.id);
        expect(restored).toBe(true);
        expect(store.state.metadata.expertName).toBe("Expert A");
        expect(store.state.metadata.confidenceLevel).toBe(2);
        expect(store.state.isDirty).toBe(true);

        store.actions.history.removeEntry(first.entry!.id);
        expect(store.state.verificationHistory).toHaveLength(1);
    });

    it("handles import of records and backward-compatible null imports cleanly", () => {
        const store = ExpertMetadataStore(CANVAS_ID.LEFT);
        expect(store.actions.record.getExportRecord()).toBeUndefined();

        store.actions.record.loadFromImport({
            metadata: {
                expertName: IMPORTED_EXPERT_NAME,
                analysisDate: "2026-09-01",
                confidenceLevel: 4,
                note: "Imported note",
            },
            verificationHistory: [
                {
                    id: "imp-1",
                    verifiedAt: "2026-09-01T12:00:00.000Z",
                    expertName: IMPORTED_EXPERT_NAME,
                    analysisDate: "2026-09-01",
                    confidenceLevel: 4,
                    note: "Imported note",
                },
            ],
        });

        const exported = store.actions.record.getExportRecord();
        expect(exported).toBeDefined();
        expect(exported?.metadata.expertName).toBe(IMPORTED_EXPERT_NAME);
        expect(exported?.verificationHistory).toHaveLength(1);

        // Legacy file without expert metadata section
        store.actions.record.loadFromImport(null);
        expect(store.state.metadata.expertName).toBe("");
        expect(store.state.verificationHistory).toEqual([]);
        expect(store.actions.record.getExportRecord()).toBeUndefined();
    });
});
