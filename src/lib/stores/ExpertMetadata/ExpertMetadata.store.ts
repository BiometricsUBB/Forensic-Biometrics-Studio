import { devtools } from "zustand/middleware";
import { CanvasMetadata } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { createWithEqualityFn } from "zustand/traditional";
import {
    ExpertMetadata,
    ExpertMetadataValidationErrors,
    VerificationHistoryEntry,
} from "@/lib/types/expert-metadata";
import { Immer, produceCallback } from "../immer.helpers";
import { createDefaultExpertMetadata } from "./expertMetadata.logic";

type State = {
    metadata: ExpertMetadata;
    verificationHistory: VerificationHistoryEntry[];
    validationErrors: ExpertMetadataValidationErrors;
    isDirty: boolean;
    lastSavedAt: string | null;
};

export function createInitialExpertMetadataState(): State {
    return {
        metadata: createDefaultExpertMetadata(),
        verificationHistory: [],
        validationErrors: {},
        isDirty: false,
        lastSavedAt: null,
    };
}

const createStore = (id: CanvasMetadata["id"]) =>
    createWithEqualityFn<Immer<State>>()(
        devtools(
            set => ({
                ...createInitialExpertMetadataState(),
                set: callback => set(produceCallback(callback)),
                reset: () => set(createInitialExpertMetadataState()),
            }),
            { name: `expert-metadata-${id}` }
        )
    );

export {
    createStore as _createExpertMetadataStore,
    type State as ExpertMetadataState,
};
