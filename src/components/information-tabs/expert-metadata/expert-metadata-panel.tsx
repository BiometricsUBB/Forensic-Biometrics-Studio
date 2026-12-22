import { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
    Calendar,
    CheckCircle2,
    Clock,
    History,
    RotateCcw,
    ShieldCheck,
    Trash2,
    User,
} from "lucide-react";
import { useCanvasContext } from "@/components/pixi/canvas/hooks/useCanvasContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { i18nKeywords } from "@/lib/locales/translation";
import { ExpertMetadataStore } from "@/lib/stores/ExpertMetadata";
import { GlobalSettingsStore } from "@/lib/stores/GlobalSettings";
import {
    EXPERT_CONFIDENCE_LEVELS,
    EXPERT_NAME_MAX_LENGTH,
    EXPERT_NOTE_MAX_LENGTH,
    ExpertConfidenceLevel,
} from "@/lib/types/expert-metadata";
import { cn } from "@/lib/utils/shadcn";

const ERROR_FIELD_CLASS = "border-destructive focus-visible:ring-destructive";

const CONFIDENCE_LABEL_KEYS: Record<ExpertConfidenceLevel, keyof i18nKeywords> =
    {
        1: "Confidence level 1",
        2: "Confidence level 2",
        3: "Confidence level 3",
        4: "Confidence level 4",
        5: "Confidence level 5",
    };

function getConfidenceLabelKey(
    level: ExpertConfidenceLevel
): keyof i18nKeywords {
    switch (level) {
        case 1:
            return CONFIDENCE_LABEL_KEYS[1];
        case 2:
            return CONFIDENCE_LABEL_KEYS[2];
        case 3:
            return CONFIDENCE_LABEL_KEYS[3];
        case 4:
            return CONFIDENCE_LABEL_KEYS[4];
        case 5:
            return CONFIDENCE_LABEL_KEYS[5];
        default:
            return CONFIDENCE_LABEL_KEYS[3];
    }
}

function formatVerificationTimestamp(isoTimestamp: string): string {
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) {
        return isoTimestamp;
    }
    return date.toLocaleString(undefined, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function ExpertMetadataPanel() {
    const { t } = useTranslation();
    const { id: canvasId } = useCanvasContext();

    const store = ExpertMetadataStore(canvasId);
    const metadata = store.use(state => state.metadata);
    const verificationHistory = store.use(state => state.verificationHistory);
    const validationErrors = store.use(state => state.validationErrors);
    const isDirty = store.use(state => state.isDirty);
    const lastSavedAt = store.use(state => state.lastSavedAt);

    const defaultExpertName = GlobalSettingsStore.use(
        state => state.settings.report?.performedBy ?? ""
    );

    const expertNameInputId = `expert-name-${canvasId}`;
    const analysisDateInputId = `analysis-date-${canvasId}`;
    const confidenceGroupId = `confidence-level-${canvasId}`;
    const noteInputId = `expert-note-${canvasId}`;

    const translateValidationKey = (errorKey?: string): string | null => {
        if (!errorKey) return null;
        return t(errorKey as keyof i18nKeywords);
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const result = store.actions.metadata.saveAndRecordVerification();
        if (result.success) {
            toast.success(t("Verification saved"));
        }
    };

    const handleRestoreEntry = (entryId: string) => {
        const restored = store.actions.history.restoreEntry(entryId);
        if (restored) {
            toast.info(t("Verification entry restored"));
        }
    };

    const expertNameError = translateValidationKey(validationErrors.expertName);
    const analysisDateError = translateValidationKey(
        validationErrors.analysisDate
    );
    const confidenceError = translateValidationKey(
        validationErrors.confidenceLevel
    );
    const noteError = translateValidationKey(validationErrors.note);

    return (
        <div className="w-full h-full min-w-0 overflow-y-auto overflow-x-hidden p-1.5 text-foreground">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-2.5 min-w-0">
                <Card className="min-w-0 overflow-hidden bg-card/80 dark:bg-card/90 border-border/60 shadow-sm">
                    <CardHeader className="p-2.5 pb-2 flex flex-row flex-wrap items-center justify-between gap-1.5 space-y-0">
                        <CardTitle className="text-sm font-semibold flex items-center gap-1.5 text-card-foreground min-w-0">
                            <ShieldCheck className="h-4 w-4 text-card-foreground/80 shrink-0" />
                            <span className="break-words">
                                {t("Expert metadata")}
                            </span>
                        </CardTitle>
                        <div className="flex items-center gap-1.5 shrink-0">
                            {isDirty ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground border border-border/50">
                                    {t("Unsaved changes")}
                                </span>
                            ) : lastSavedAt ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/15 text-foreground border border-border/60 flex items-center gap-1">
                                    <CheckCircle2 className="h-3 w-3 text-card-foreground/80" />
                                    {t("Verified")}
                                </span>
                            ) : null}
                        </div>
                    </CardHeader>

                    <CardContent className="p-2.5 pt-1 min-w-0">
                        <form
                            onSubmit={handleSubmit}
                            className="space-y-2.5 min-w-0"
                        >
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-2.5 min-w-0">
                                <div className="flex flex-col gap-1 min-w-0">
                                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                        <Label
                                            htmlFor={expertNameInputId}
                                            className="text-xs text-foreground leading-snug"
                                        >
                                            {t("Expert identifier")}
                                        </Label>
                                        {defaultExpertName &&
                                            metadata.expertName.trim() ===
                                                "" && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        store.actions.metadata.updateField(
                                                            "expertName",
                                                            defaultExpertName
                                                        )
                                                    }
                                                    className="text-[11px] text-foreground/80 hover:text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded"
                                                >
                                                    {t("Use default expert")}
                                                </button>
                                            )}
                                    </div>
                                    <Input
                                        id={expertNameInputId}
                                        variant="outline"
                                        maxLength={EXPERT_NAME_MAX_LENGTH}
                                        value={metadata.expertName}
                                        onChange={e =>
                                            store.actions.metadata.updateField(
                                                "expertName",
                                                e.target.value
                                            )
                                        }
                                        placeholder={t(
                                            "Expert identifier placeholder"
                                        )}
                                        aria-invalid={Boolean(expertNameError)}
                                        className={cn(
                                            "h-8 min-w-0 w-full text-xs bg-background/80 dark:bg-background/60 text-foreground",
                                            expertNameError && ERROR_FIELD_CLASS
                                        )}
                                    />
                                    {expertNameError && (
                                        <p
                                            role="alert"
                                            className="text-[11px] text-destructive"
                                        >
                                            {expertNameError}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1 min-w-0">
                                    <Label
                                        htmlFor={analysisDateInputId}
                                        className="text-xs text-foreground leading-snug"
                                    >
                                        {t("Analysis date")}
                                    </Label>
                                    <Input
                                        id={analysisDateInputId}
                                        type="date"
                                        variant="outline"
                                        value={metadata.analysisDate}
                                        onChange={e =>
                                            store.actions.metadata.updateField(
                                                "analysisDate",
                                                e.target.value
                                            )
                                        }
                                        aria-invalid={Boolean(
                                            analysisDateError
                                        )}
                                        className={cn(
                                            "h-8 min-w-0 w-full text-xs bg-background/80 dark:bg-background/60 text-foreground dark:[color-scheme:dark]",
                                            analysisDateError &&
                                                ERROR_FIELD_CLASS
                                        )}
                                    />
                                    {analysisDateError && (
                                        <p
                                            role="alert"
                                            className="text-[11px] text-destructive"
                                        >
                                            {analysisDateError}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col gap-1 min-w-0">
                                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                    <Label
                                        htmlFor={confidenceGroupId}
                                        className="text-xs text-foreground leading-snug"
                                    >
                                        {t("Confidence level")} (1–5)
                                    </Label>
                                    <span className="text-[11px] font-medium text-muted-foreground">
                                        {metadata.confidenceLevel}/5 —{" "}
                                        {t(
                                            getConfidenceLabelKey(
                                                metadata.confidenceLevel
                                            )
                                        )}
                                    </span>
                                </div>
                                <div
                                    id={confidenceGroupId}
                                    role="radiogroup"
                                    aria-label={t("Confidence level")}
                                    className="grid grid-cols-5 gap-1 min-w-0"
                                >
                                    {EXPERT_CONFIDENCE_LEVELS.map(level => {
                                        const isSelected =
                                            metadata.confidenceLevel === level;
                                        return (
                                            <Button
                                                key={level}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                variant={
                                                    isSelected
                                                        ? "default"
                                                        : "outline"
                                                }
                                                size="sm"
                                                onClick={() =>
                                                    store.actions.metadata.updateField(
                                                        "confidenceLevel",
                                                        level
                                                    )
                                                }
                                                className={cn(
                                                    "h-7 px-0 min-w-0 w-full text-xs font-semibold tabular-nums",
                                                    !isSelected &&
                                                        "bg-background/70 dark:bg-background/50 text-foreground hover:bg-accent hover:text-accent-foreground"
                                                )}
                                                title={`${level}/5 — ${t(getConfidenceLabelKey(level))}`}
                                            >
                                                {level}
                                            </Button>
                                        );
                                    })}
                                </div>
                                {confidenceError && (
                                    <p
                                        role="alert"
                                        className="text-[11px] text-destructive"
                                    >
                                        {confidenceError}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1 min-w-0">
                                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                    <Label
                                        htmlFor={noteInputId}
                                        className="text-xs text-foreground"
                                    >
                                        {t("Expert note")}
                                    </Label>
                                    <span className="text-[11px] text-muted-foreground tabular-nums">
                                        {metadata.note.length}/
                                        {EXPERT_NOTE_MAX_LENGTH}
                                    </span>
                                </div>
                                <Textarea
                                    id={noteInputId}
                                    rows={2}
                                    maxLength={EXPERT_NOTE_MAX_LENGTH}
                                    value={metadata.note}
                                    onChange={e =>
                                        store.actions.metadata.updateField(
                                            "note",
                                            e.target.value
                                        )
                                    }
                                    placeholder={t("Expert note placeholder")}
                                    aria-invalid={Boolean(noteError)}
                                    className={cn(
                                        "min-h-[56px] min-w-0 w-full text-xs resize-y bg-background/80 dark:bg-background/60 text-foreground",
                                        noteError && ERROR_FIELD_CLASS
                                    )}
                                />
                                {noteError && (
                                    <p
                                        role="alert"
                                        className="text-[11px] text-destructive"
                                    >
                                        {noteError}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        store.actions.metadata.clearForm()
                                    }
                                    className="h-auto min-h-7 py-1 px-2.5 text-xs whitespace-normal text-center max-w-full"
                                >
                                    {t("Clear")}
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    className="h-auto min-h-7 py-1 px-2.5 text-xs whitespace-normal text-center max-w-full"
                                >
                                    {t("Save verification")}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <Card className="min-w-0 overflow-hidden bg-card/80 dark:bg-card/90 border-border/60 shadow-sm flex flex-col">
                    <CardHeader className="p-2.5 pb-2 flex flex-row flex-wrap items-center justify-between gap-1.5 space-y-0">
                        <CardTitle className="text-sm font-semibold flex items-center gap-1.5 text-card-foreground min-w-0">
                            <History className="h-4 w-4 text-card-foreground/80 shrink-0" />
                            <span className="break-words">
                                {t("Verification history")}
                            </span>
                            <span className="text-xs font-normal text-muted-foreground tabular-nums shrink-0">
                                ({verificationHistory.length})
                            </span>
                        </CardTitle>
                        {verificationHistory.length > 0 && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                    store.actions.history.clearHistory()
                                }
                                className="h-auto min-h-6 py-0.5 px-2 text-[11px] text-muted-foreground hover:text-destructive whitespace-normal"
                            >
                                {t("Clear history")}
                            </Button>
                        )}
                    </CardHeader>

                    <Separator className="bg-border/40" />

                    <CardContent className="p-2.5 pt-2 flex-1 overflow-auto min-w-0">
                        {verificationHistory.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full min-h-[120px] text-center text-xs text-muted-foreground gap-1.5">
                                <History className="h-5 w-5 opacity-50" />
                                <p>{t("No verification history yet")}</p>
                            </div>
                        ) : (
                            <ul className="space-y-2">
                                {verificationHistory.map(entry => (
                                    <li
                                        key={entry.id}
                                        className="rounded-md border border-border/50 bg-background/70 dark:bg-background/40 p-2 text-xs transition-colors hover:border-border"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-foreground flex items-center gap-1 truncate">
                                                        <User className="h-3 w-3 text-muted-foreground shrink-0" />
                                                        <span className="truncate">
                                                            {entry.expertName ||
                                                                "—"}
                                                        </span>
                                                    </span>
                                                    <span className="px-1.5 py-0.5 rounded bg-primary/15 text-foreground border border-primary/30 font-mono text-[11px] tabular-nums">
                                                        {entry.confidenceLevel}
                                                        /5
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                                        <Calendar className="h-3 w-3 shrink-0" />
                                                        {entry.analysisDate}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                                        <Clock className="h-3 w-3 shrink-0" />
                                                        {formatVerificationTimestamp(
                                                            entry.verifiedAt
                                                        )}
                                                    </span>
                                                </div>

                                                {entry.note && (
                                                    <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words pt-0.5">
                                                        {entry.note}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm-icon"
                                                    title={t("Restore to form")}
                                                    aria-label={t(
                                                        "Restore to form"
                                                    )}
                                                    onClick={() =>
                                                        handleRestoreEntry(
                                                            entry.id
                                                        )
                                                    }
                                                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                                >
                                                    <RotateCcw className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm-icon"
                                                    title={t("Delete entry")}
                                                    aria-label={t(
                                                        "Delete entry"
                                                    )}
                                                    onClick={() =>
                                                        store.actions.history.removeEntry(
                                                            entry.id
                                                        )
                                                    }
                                                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
