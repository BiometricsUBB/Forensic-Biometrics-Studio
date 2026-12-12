import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PDFDocument } from "pdf-lib";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { PointMarking } from "@/lib/markings/PointMarking";
import { PolygonMarking } from "@/lib/markings/PolygonMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
import { SIGNATURE_TYPE_NAME } from "@/lib/signature/signature-constants";
import {
    TINY_PNG_BYTES,
    TINY_PNG_DATA_URL,
    createIdentityT,
    createMockCanvasElement,
    createPixiMock,
    installReportDomMocks,
    makeMockSprite,
} from "../helpers/reportTestUtils";

type MarkingType = import("@/lib/markings/MarkingType").MarkingType;
type ShoeprintComparisonRun =
    import("@/lib/shoeprint/shoeprint-comparison").ShoeprintComparisonRun;

const GENERATE_REPORT_LABEL = "Generate report";
const REPORT_GENERATION_TITLE = "Report generation";
const REPORT_GENERATED_TOAST = "Report generated";

const makeComparisonRun = (): ShoeprintComparisonRun => ({
    result: {
        schemaVersion: 1,
        status: "ok",
        engine: {
            library: "shoeprintr",
            libraryVersion: "0.2.0",
            rVersion: "4.4.0",
            cores: 4,
        },
        parameters: {
            maxRotationAngle: 30,
            circleRadius: 48,
            seed: 1,
        },
        questioned: { points: 4200, width: 300, height: 700 },
        known: { points: 4300, width: 305, height: 705 },
        regions: [
            {
                index: 1,
                inputCenter: { x: 100, y: 200 },
                inputRadius: 48,
                referenceCenter: { x: 102, y: 201 },
                referenceRadius: 48,
                cliqueSize: 16,
                rotationAngle: 0.75,
                referenceOverlap: 0.78,
                inputOverlap: 0.8,
                medianSquaredDistance: 0.35,
            },
        ],
        regionPairs: [
            {
                pair: "1-2",
                inputDistance: 96,
                referenceDistance: 98.4,
                absoluteDifference: 2.4,
            },
        ],
        summary: {
            meanCliqueSize: 16,
            meanInputOverlap: 0.8,
            meanReferenceOverlap: 0.78,
            meanMedianSquaredDistance: 0.35,
            sdRotationAngle: 0.5,
            meanAbsoluteTriangleDifference: 2.4,
        },
        durationSeconds: 2.1,
    },
    plotDataUrl: TINY_PNG_DATA_URL,
    extraction: {
        left: {
            points: [],
            rawPointCount: 4200,
            width: 300,
            height: 700,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.24,
        },
        right: {
            points: [],
            rawPointCount: 4300,
            width: 305,
            height: 705,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.25,
        },
    },
    scaleWarning: null,
    startedAt: "2026-12-09T12:00:00Z",
    durationMs: 2100,
});

describe("Report generation and PDF export E2E flows", () => {
    let restoreDomMocks: () => void;
    let html2canvasMock: jest.Mock;
    let saveMock: jest.Mock;
    let readFileMock: jest.Mock;
    let writeFileMock: jest.Mock;
    let getVersionMock: jest.Mock;
    let invokeMock: jest.Mock;
    let toastSuccessMock: jest.Mock;
    let toastErrorMock: jest.Mock;
    let showErrorDialogMock: jest.Mock;

    let mockWorkingModeState = { workingMode: WORKING_MODE.FINGERPRINT };
    let mockGlobalSettingsState = {
        settings: {
            language: "en",
            report: {
                performedBy: "Jan Kowalski",
                department: "Forensic Lab",
                addressLine1: "ul. Miła 1",
                addressLine2: "02-520 Warszawa",
                addressLine3: "",
                addressLine4: "",
            },
        },
    };
    let mockMarkingsByCanvas = {
        left: { markings: [] as unknown[], markingsHash: "left-hash" },
        right: { markings: [] as unknown[], markingsHash: "right-hash" },
    };
    let mockMarkingTypesState: { types: MarkingType[] } = { types: [] };
    let mockViewports: {
        left: { children: unknown[] } | null;
        right: { children: unknown[] } | null;
    } = { left: null, right: null };
    let mockComparisonState: { run: ShoeprintComparisonRun | null } = {
        run: null,
    };

    let ReportDialog: import("react").ComponentType<{ className?: string }>;
    let ReportShoeprintDialog: import("react").ComponentType<{
        className?: string;
    }>;

    const i18nMock = {
        language: "en",
        changeLanguage: jest.fn(async (lang: string) => {
            i18nMock.language = lang;
        }),
        loadNamespaces: jest.fn(async () => undefined),
        getFixedT: jest.fn(() => createIdentityT()),
    };

    beforeAll(() => {
        html2canvasMock = jest.fn(async (page: HTMLElement) => {
            const isLandscape = page.classList.contains("landscape");
            return createMockCanvasElement(
                isLandscape ? 1123 : 794,
                isLandscape ? 794 : 1123
            );
        });
        saveMock = jest.fn(async () => "C:/exports/generated-report.pdf");
        readFileMock = jest.fn(async () => TINY_PNG_BYTES);
        writeFileMock = jest.fn(async () => undefined);
        getVersionMock = jest.fn(async () => "0.6.12");
        invokeMock = jest.fn(async () => "E2E-MACHINE-01");
        toastSuccessMock = jest.fn();
        toastErrorMock = jest.fn();
        showErrorDialogMock = jest.fn();

        jest.doMock("react-i18next", () => ({
            useTranslation: () => ({
                t: (key: string) => key,
                i18n: i18nMock,
            }),
        }));
        jest.doMock("@/lib/locales/i18n", () => ({
            __esModule: true,
            default: i18nMock,
        }));
        jest.doMock("sonner", () => ({
            toast: {
                success: toastSuccessMock,
                error: toastErrorMock,
            },
        }));
        jest.doMock("@/lib/utils/const", () => ({
            IS_DEV_ENVIRONMENT: false,
            ICON: { SIZE: 20, STROKE_WIDTH: 1.5 },
        }));
        jest.doMock("@/lib/errors/showErrorDialog", () => ({
            showErrorDialog: showErrorDialogMock,
        }));
        jest.doMock("html2canvas", () => ({
            __esModule: true,
            default: html2canvasMock,
        }));
        jest.doMock("@tauri-apps/plugin-dialog", () => ({ save: saveMock }));
        jest.doMock("@tauri-apps/plugin-fs", () => ({
            readFile: readFileMock,
            writeFile: writeFileMock,
        }));
        jest.doMock("@tauri-apps/api/app", () => ({
            getVersion: getVersionMock,
        }));
        jest.doMock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));
        jest.doMock("pixi.js", () => createPixiMock());
        jest.doMock(
            "@/components/pixi/overlays/markings/marking.utils",
            () => ({
                drawMarking: jest.fn(),
            })
        );
        jest.doMock("@/lib/stores/WorkingMode", () => ({
            WorkingModeStore: {
                get state() {
                    return mockWorkingModeState;
                },
                use: <T,>(selector: (s: typeof mockWorkingModeState) => T) =>
                    selector(mockWorkingModeState),
            },
        }));
        jest.doMock("@/lib/stores/GlobalSettings", () => ({
            GlobalSettingsStore: {
                get state() {
                    return mockGlobalSettingsState;
                },
                use: <T,>(selector: (s: typeof mockGlobalSettingsState) => T) =>
                    selector(mockGlobalSettingsState),
            },
        }));
        jest.doMock("@/lib/stores/Markings", () => ({
            MarkingsStore: (id: string) => {
                const slice =
                    id === "left"
                        ? mockMarkingsByCanvas.left
                        : mockMarkingsByCanvas.right;
                return {
                    state: slice,
                    use: <T,>(selector: (s: typeof slice) => T) =>
                        selector(slice),
                };
            },
        }));
        jest.doMock("@/lib/stores/MarkingTypes/MarkingTypes", () => ({
            MarkingTypesStore: {
                get state() {
                    return mockMarkingTypesState;
                },
                use: <T,>(selector: (s: typeof mockMarkingTypesState) => T) =>
                    selector(mockMarkingTypesState),
            },
        }));
        jest.doMock("@/lib/stores/Tracing/Tracing.store", () => ({
            TracingStore: () => ({
                getState: () => ({ paths: [] }),
            }),
        }));
        jest.doMock("@/lib/stores/ShoeprintComparison", () => ({
            ShoeprintComparisonStore: {
                get state() {
                    return mockComparisonState;
                },
                use: <T,>(selector: (s: typeof mockComparisonState) => T) =>
                    selector(mockComparisonState),
            },
        }));
        jest.doMock("@/components/pixi/canvas/hooks/useCanvas", () => ({
            getCanvas: (id: string) => ({
                viewport:
                    id === "left" ? mockViewports.left : mockViewports.right,
            }),
        }));

        ({ ReportDialog } =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/components/dialogs/report/report-dialog") as {
                ReportDialog: import("react").ComponentType<{
                    className?: string;
                }>;
            });
        ({ ReportShoeprintDialog } =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/components/dialogs/report/report-shoeprint-dialog") as {
                ReportShoeprintDialog: import("react").ComponentType<{
                    className?: string;
                }>;
            });
    });

    beforeEach(() => {
        jest.clearAllMocks();
        restoreDomMocks = installReportDomMocks({ width: 400, height: 300 });
        i18nMock.language = "en";

        mockWorkingModeState = { workingMode: WORKING_MODE.FINGERPRINT };
        mockGlobalSettingsState = {
            settings: {
                language: "en",
                report: {
                    performedBy: "Jan Kowalski",
                    department: "Forensic Lab",
                    addressLine1: "ul. Miła 1",
                    addressLine2: "02-520 Warszawa",
                    addressLine3: "",
                    addressLine4: "",
                },
            },
        };
        mockMarkingsByCanvas = {
            left: { markings: [], markingsHash: "left-hash" },
            right: { markings: [], markingsHash: "right-hash" },
        };
        mockMarkingTypesState = { types: [] };
        mockViewports = {
            left: {
                children: [makeMockSprite("left.png", "C:/images/left.png")],
            },
            right: {
                children: [makeMockSprite("right.png", "C:/images/right.png")],
            },
        };
        mockComparisonState = { run: null };
    });

    afterEach(() => {
        restoreDomMocks();
    });

    it("completes the full Fingerprint report dialog -> PDF generation -> file export E2E flow", async () => {
        const pointType: MarkingType = {
            id: "fp-point",
            name: "ridgeending",
            displayName: "Ridge Ending",
            markingClass: MARKING_CLASS.POINT,
            backgroundColor: "#ff0000",
            textColor: "#ffffff",
            size: 10,
            category: WORKING_MODE.FINGERPRINT,
        };
        mockMarkingTypesState.types = [pointType];
        mockMarkingsByCanvas.left = {
            markings: [
                new PointMarking(1, { x: 80, y: 90 }, pointType.id, ["pair-1"]),
                new PointMarking(2, { x: 140, y: 160 }, pointType.id, [
                    "pair-2",
                ]),
            ],
            markingsHash: "fp-left-1",
        };
        mockMarkingsByCanvas.right = {
            markings: [
                new PointMarking(1, { x: 85, y: 92 }, pointType.id, ["pair-1"]),
                new PointMarking(2, { x: 145, y: 162 }, pointType.id, [
                    "pair-2",
                ]),
            ],
            markingsHash: "fp-right-1",
        };

        render(<ReportDialog />);

        const triggerBtn = screen.getByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        expect(triggerBtn).toBeEnabled();
        fireEvent.click(triggerBtn);

        expect(
            await screen.findByText(REPORT_GENERATION_TITLE)
        ).toBeInTheDocument();

        // Update metadata fields in the dialog
        fireEvent.change(screen.getByLabelText("Performed by"), {
            target: { value: "Dr Anna Nowak" },
        });
        fireEvent.change(screen.getByLabelText("Department"), {
            target: { value: "Dactyloscopy Unit" },
        });
        fireEvent.change(screen.getByLabelText("Language"), {
            target: { value: "pl" },
        });

        // Submit the dialog (the second GENERATE_REPORT_LABEL button is inside the modal)
        const generateButtons = screen.getAllByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        const submitBtn = generateButtons[generateButtons.length - 1];
        expect(submitBtn).toBeDefined();
        fireEvent.click(submitBtn!);

        await waitFor(() => {
            expect(writeFileMock).toHaveBeenCalledTimes(1);
        });

        const [writtenPath, writtenBytes] = writeFileMock.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        expect(writtenPath).toBe("C:/exports/generated-report.pdf");
        expect(Buffer.from(writtenBytes.slice(0, 5)).toString("ascii")).toBe(
            "%PDF-"
        );

        const pdf = await PDFDocument.load(writtenBytes);
        // 1 cover + 4 figures + 1 overview + 1 detail page = 7 pages
        expect(pdf.getPageCount()).toBe(7);

        expect(toastSuccessMock).toHaveBeenCalledWith(REPORT_GENERATED_TOAST);
        await waitFor(() => {
            expect(
                screen.queryByText(REPORT_GENERATION_TITLE)
            ).not.toBeInTheDocument();
        });
    });

    it("surfaces errors via toast and error dialog when PDF export fails in ReportDialog", async () => {
        const consoleErrorSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => {});
        writeFileMock.mockRejectedValueOnce(new Error("Disk full"));

        const pointType: MarkingType = {
            id: "fp-point",
            name: "ridgeending",
            displayName: "Ridge Ending",
            markingClass: MARKING_CLASS.POINT,
            backgroundColor: "#ff0000",
            textColor: "#ffffff",
            size: 10,
            category: WORKING_MODE.FINGERPRINT,
        };
        mockMarkingTypesState.types = [pointType];
        mockMarkingsByCanvas.left = {
            markings: [
                new PointMarking(1, { x: 80, y: 90 }, pointType.id, ["pair-1"]),
            ],
            markingsHash: "fp-left-err",
        };
        mockMarkingsByCanvas.right = {
            markings: [
                new PointMarking(1, { x: 85, y: 92 }, pointType.id, ["pair-1"]),
            ],
            markingsHash: "fp-right-err",
        };

        render(<ReportDialog />);
        fireEvent.click(
            screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
        );
        expect(
            await screen.findByText(REPORT_GENERATION_TITLE)
        ).toBeInTheDocument();

        const generateButtons = screen.getAllByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(showErrorDialogMock).toHaveBeenCalledWith(
                expect.stringContaining("Disk full"),
                "error"
            );
        });
        expect(toastErrorMock).toHaveBeenCalledWith(
            expect.stringContaining("Disk full")
        );
        consoleErrorSpy.mockRestore();
    });

    it("completes the Signature report E2E flow via ReportDialog", async () => {
        mockWorkingModeState.workingMode = WORKING_MODE.SIGNATURE;

        const outlineType: MarkingType = {
            id: "sig-outline",
            name: SIGNATURE_TYPE_NAME.OUTLINE,
            displayName: "Outline",
            markingClass: MARKING_CLASS.POLYGON,
            backgroundColor: "#00ff00",
            textColor: "#000000",
            size: 8,
            category: WORKING_MODE.SIGNATURE,
        };
        const w1Type: MarkingType = {
            id: "sig-w1",
            name: SIGNATURE_TYPE_NAME.W1,
            displayName: "W1",
            markingClass: MARKING_CLASS.LINE_SEGMENT,
            backgroundColor: "#0000ff",
            textColor: "#ffffff",
            size: 8,
            category: WORKING_MODE.SIGNATURE,
        };
        mockMarkingTypesState.types = [outlineType, w1Type];

        const pentagon = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 120, y: 60 },
            { x: 60, y: 100 },
            { x: 10, y: 50 },
        ];
        mockMarkingsByCanvas.left = {
            markings: [
                new PolygonMarking(1, { x: 0, y: 0 }, outlineType.id, pentagon),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 120,
                    y: 0,
                }),
            ],
            markingsHash: "sig-left",
        };
        mockMarkingsByCanvas.right = {
            markings: [
                new PolygonMarking(1, { x: 0, y: 0 }, outlineType.id, pentagon),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 118,
                    y: 0,
                }),
            ],
            markingsHash: "sig-right",
        };

        render(<ReportDialog />);

        const triggerBtn = screen.getByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        expect(triggerBtn).toBeEnabled();
        fireEvent.click(triggerBtn);

        expect(
            await screen.findByText(REPORT_GENERATION_TITLE)
        ).toBeInTheDocument();
        // Fingerprint-only section should not render in signature mode
        expect(
            screen.queryByText("Include matched only")
        ).not.toBeInTheDocument();

        const generateButtons = screen.getAllByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(writeFileMock).toHaveBeenCalledTimes(1);
        });

        expect(saveMock).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultPath: expect.stringMatching(
                    /^signature-report-[a-f0-9]{32}\.pdf$/
                ),
            })
        );
        const [, writtenBytes] = writeFileMock.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        const pdf = await PDFDocument.load(writtenBytes);
        expect(pdf.getPageCount()).toBe(5);
        expect(toastSuccessMock).toHaveBeenCalledWith(REPORT_GENERATED_TOAST);
    });

    it("completes the Shoeprint report E2E flow via ReportShoeprintDialog including comparison pages", async () => {
        mockWorkingModeState.workingMode = WORKING_MODE.SHOEPRINT;

        const pType: MarkingType = {
            id: "p-1",
            name: "P: Sole",
            displayName: "P: Sole",
            markingClass: MARKING_CLASS.POINT,
            backgroundColor: "#cc0000",
            textColor: "#ffffff",
            size: 10,
            category: WORKING_MODE.SHOEPRINT,
        };
        const uType: MarkingType = {
            id: "u-1",
            name: "U: Cut",
            displayName: "U: Cut",
            markingClass: MARKING_CLASS.POINT,
            backgroundColor: "#2ecc71",
            textColor: "#ffffff",
            size: 10,
            category: WORKING_MODE.SHOEPRINT,
        };
        mockMarkingTypesState.types = [pType, uType];
        mockMarkingsByCanvas.left = {
            markings: [
                new PointMarking(1, { x: 60, y: 70 }, pType.id),
                new PointMarking(2, { x: 140, y: 150 }, uType.id),
            ],
            markingsHash: "shoe-left",
        };
        mockMarkingsByCanvas.right = {
            markings: [
                new PointMarking(1, { x: 62, y: 72 }, pType.id),
                new PointMarking(2, { x: 142, y: 152 }, uType.id),
            ],
            markingsHash: "shoe-right",
        };
        mockComparisonState.run = makeComparisonRun();

        render(<ReportShoeprintDialog />);

        const triggerBtn = screen.getByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        expect(triggerBtn).toBeEnabled();
        fireEvent.click(triggerBtn);

        expect(
            await screen.findByText(REPORT_GENERATION_TITLE)
        ).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Report title"), {
            target: { value: "Case #42 Shoeprint Analysis" },
        });
        fireEvent.change(screen.getByLabelText("Unique features color"), {
            target: { value: "green" },
        });

        const generateButtons = screen.getAllByRole("button", {
            name: GENERATE_REPORT_LABEL,
        });
        fireEvent.click(generateButtons[generateButtons.length - 1]!);

        await waitFor(() => {
            expect(writeFileMock).toHaveBeenCalledTimes(1);
        });

        expect(saveMock).toHaveBeenCalledWith(
            expect.objectContaining({
                defaultPath: expect.stringMatching(
                    /^shoeprint-report-[a-f0-9]{32}\.pdf$/
                ),
            })
        );
        const [, writtenBytes] = writeFileMock.mock.calls[0] as [
            string,
            Uint8Array,
        ];
        const pdf = await PDFDocument.load(writtenBytes);
        // 1 cover + 4 figures + 1 P: page + 1 U: overview + 1 U: detail + 2 comparison pages = 10 pages
        expect(pdf.getPageCount()).toBe(10);
        expect(toastSuccessMock).toHaveBeenCalledWith(REPORT_GENERATED_TOAST);
    });

    it("disables report dialog triggers when prerequisites are not met", () => {
        // Empty markings in fingerprint mode -> disabled
        mockWorkingModeState.workingMode = WORKING_MODE.FINGERPRINT;
        const { unmount } = render(<ReportDialog />);
        expect(
            screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
        ).toBeDisabled();
        unmount();

        // Empty markings in shoeprint mode -> disabled
        mockWorkingModeState.workingMode = WORKING_MODE.SHOEPRINT;
        render(<ReportShoeprintDialog />);
        expect(
            screen.getByRole("button", { name: GENERATE_REPORT_LABEL })
        ).toBeDisabled();
    });
});
