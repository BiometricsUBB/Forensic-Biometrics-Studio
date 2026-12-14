import { PDFDocument } from "pdf-lib";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { PointMarking } from "@/lib/markings/PointMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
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

type RenderUtilsModule = typeof import("@/lib/report/shoeprint/render-utils");
type PageBuildersModule = typeof import("@/lib/report/shoeprint/page-builders");
type ComparisonPagesModule =
    typeof import("@/lib/report/shoeprint/comparison-pages");
type CalloutPlacementModule =
    typeof import("@/lib/report/shoeprint/callout-placement");
type ShoeprintReportModule =
    typeof import("@/lib/report/generate-report-shoeprint-pdf");

const makeType = (
    id: string,
    displayName: string,
    markingClass = MARKING_CLASS.POINT
): MarkingType => ({
    id,
    name: displayName,
    displayName,
    markingClass,
    backgroundColor: "#cc0000",
    textColor: "#ffffff",
    size: 10,
    category: WORKING_MODE.SHOEPRINT,
});

const makeComparisonRun = (
    overrides?: Partial<ShoeprintComparisonRun>
): ShoeprintComparisonRun => ({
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
            seed: 42,
        },
        questioned: { points: 5000, width: 300, height: 700 },
        known: { points: 5200, width: 310, height: 710 },
        regions: [
            {
                index: 1,
                inputCenter: { x: 100, y: 200 },
                inputRadius: 48,
                referenceCenter: { x: 105, y: 205 },
                referenceRadius: 48,
                cliqueSize: 18,
                rotationAngle: 1.25,
                referenceOverlap: 0.72,
                inputOverlap: 0.75,
                medianSquaredDistance: 0.412,
            },
        ],
        regionPairs: [
            {
                pair: "1-2",
                inputDistance: 120,
                referenceDistance: 124.8,
                absoluteDifference: 4.8,
            },
        ],
        summary: {
            meanCliqueSize: 18,
            meanInputOverlap: 0.75,
            meanReferenceOverlap: 0.72,
            meanMedianSquaredDistance: 0.412,
            sdRotationAngle: 0.85,
            meanAbsoluteTriangleDifference: 4.8,
        },
        durationSeconds: 3.2,
    },
    plotDataUrl: TINY_PNG_DATA_URL,
    extraction: {
        left: {
            points: [],
            rawPointCount: 5000,
            width: 300,
            height: 700,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.25,
        },
        right: {
            points: [],
            rawPointCount: 5200,
            width: 310,
            height: 710,
            unitsPerMm: 2.4,
            calibrated: true,
            threshold: 128,
            inverted: false,
            foregroundRatio: 0.26,
        },
    },
    scaleWarning: null,
    startedAt: "2026-12-09T12:00:00Z",
    durationMs: 3200,
    ...overrides,
});

describe("shoeprint report modules", () => {
    let restoreDomMocks: () => void;
    let html2canvasMock: jest.Mock;
    let saveMock: jest.Mock;
    let readFileMock: jest.Mock;
    let writeFileMock: jest.Mock;
    let getVersionMock: jest.Mock;
    let invokeMock: jest.Mock;

    let mockWorkingModeState = { workingMode: WORKING_MODE.SHOEPRINT };
    let mockGlobalSettingsState: {
        settings: {
            language: string;
            report: {
                performedBy: string;
                department: string;
                addressLine1: string;
                addressLine2: string;
                addressLine3: string;
                addressLine4: string;
            };
        };
    };
    let mockMarkingsByCanvas: { left: unknown[]; right: unknown[] };
    let mockMarkingTypesState: { types: MarkingType[] };
    let mockViewports: {
        left: { children: unknown[] } | null;
        right: { children: unknown[] } | null;
    };
    let mockComparisonState: { run: ShoeprintComparisonRun | null };

    let renderUtils: RenderUtilsModule;
    let pageBuilders: PageBuildersModule;
    let comparisonPages: ComparisonPagesModule;
    let calloutPlacement: CalloutPlacementModule;
    let shoeprintReport: ShoeprintReportModule;

    beforeEach(() => {
        jest.resetModules();
        restoreDomMocks = installReportDomMocks({ width: 400, height: 300 });

        html2canvasMock = jest.fn(async () =>
            createMockCanvasElement(794, 1123)
        );
        saveMock = jest.fn(async () => "C:/tmp/shoeprint-report.pdf");
        readFileMock = jest.fn(async () => TINY_PNG_BYTES);
        writeFileMock = jest.fn(async () => undefined);
        getVersionMock = jest.fn(async () => "0.6.12");
        invokeMock = jest.fn(async () => "MACHINE-SHOE");

        mockWorkingModeState = { workingMode: WORKING_MODE.SHOEPRINT };
        mockGlobalSettingsState = {
            settings: {
                language: "pl",
                report: {
                    performedBy: "Jan Kowalski",
                    department: "Traseologia",
                    addressLine1: "ul. Miła 1",
                    addressLine2: "02-520 Warszawa",
                    addressLine3: "",
                    addressLine4: "",
                },
            },
        };
        mockMarkingsByCanvas = { left: [], right: [] };
        mockMarkingTypesState = { types: [] };
        mockViewports = { left: null, right: null };
        mockComparisonState = { run: null };

        const i18nMock = {
            language: "pl",
            changeLanguage: jest.fn(async (lang: string) => {
                i18nMock.language = lang;
            }),
            loadNamespaces: jest.fn(async () => undefined),
            getFixedT: jest.fn(() => createIdentityT()),
        };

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
            },
        }));
        jest.doMock("@/lib/stores/GlobalSettings", () => ({
            GlobalSettingsStore: {
                get state() {
                    return mockGlobalSettingsState;
                },
            },
        }));
        jest.doMock("@/lib/stores/Markings", () => ({
            MarkingsStore: (id: string) => ({
                state: {
                    markings:
                        id === "left"
                            ? mockMarkingsByCanvas.left
                            : mockMarkingsByCanvas.right,
                },
            }),
        }));
        jest.doMock("@/lib/stores/MarkingTypes/MarkingTypes", () => ({
            MarkingTypesStore: {
                get state() {
                    return mockMarkingTypesState;
                },
            },
        }));
        jest.doMock("@/lib/stores/ShoeprintComparison", () => ({
            ShoeprintComparisonStore: {
                get state() {
                    return mockComparisonState;
                },
            },
        }));
        jest.doMock("@/components/pixi/canvas/hooks/useCanvas", () => ({
            getCanvas: (id: string) => ({
                viewport:
                    id === "left" ? mockViewports.left : mockViewports.right,
            }),
        }));
        jest.doMock("@/lib/locales/i18n", () => ({
            __esModule: true,
            default: i18nMock,
        }));

        renderUtils =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/shoeprint/render-utils") as RenderUtilsModule;
        pageBuilders =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/shoeprint/page-builders") as PageBuildersModule;
        comparisonPages =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/shoeprint/comparison-pages") as ComparisonPagesModule;
        calloutPlacement =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/shoeprint/callout-placement") as CalloutPlacementModule;
        shoeprintReport =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/generate-report-shoeprint-pdf") as ShoeprintReportModule;
    });

    afterEach(() => {
        restoreDomMocks();
        document.body.innerHTML = "";
    });

    describe("render-utils", () => {
        it("reads sprite path and computes SHA-256 checksum in getImageMeta", async () => {
            const sprite = makeMockSprite("shoe.png", "C:/shoe.png");
            expect(renderUtils.getSpritePath(sprite)).toBe("C:/shoe.png");

            const meta = await renderUtils.getImageMeta(sprite);
            expect(meta.name).toBe("shoe.png");
            expect(meta.width).toBe(400);
            expect(meta.height).toBe(300);
            expect(meta.checksum).toMatch(/^[a-f0-9]{64}$/);
        });

        it("throws when sprite path is missing", async () => {
            const sprite = makeMockSprite("no-path.png");
            expect(renderUtils.getSpritePath(sprite)).toBeNull();
            await expect(renderUtils.getImageMeta(sprite)).rejects.toThrow(
                "Missing image path for report generation."
            );
        });

        it("computes marking center and extent for point vs line segment markings", () => {
            const point = new PointMarking(1, { x: 40, y: 60 }, "t1");
            expect(renderUtils.getMarkingCenter(point)).toEqual({
                x: 40,
                y: 60,
            });
            expect(renderUtils.getMarkingExtent(point)).toBe(20);

            const line = new LineSegmentMarking(2, { x: 10, y: 20 }, "t2", {
                x: 90,
                y: 60,
            });
            expect(renderUtils.getMarkingCenter(line)).toEqual({
                x: 50,
                y: 40,
            });
            expect(renderUtils.getMarkingExtent(line)).toBe(80);
        });

        it("crops canvas to requested square dimensions", () => {
            const source = createMockCanvasElement(200, 200);
            const cropped = renderUtils.cropCanvas(source, 50, 50, 80);

            expect(cropped.width).toBe(80);
            expect(cropped.height).toBe(80);
        });
    });

    describe("page-builders", () => {
        it("converts numeric and string CSS colors with fallback", () => {
            expect(pageBuilders.toCssColor(0x00ff00, "#000000")).toBe(
                "#00ff00"
            );
            expect(pageBuilders.toCssColor("#123456", "#000000")).toBe(
                "#123456"
            );
            expect(pageBuilders.toCssColor("   ", "#abcdef")).toBe("#abcdef");
            expect(pageBuilders.toCssColor(null, "#abcdef")).toBe("#abcdef");
        });

        it("escapes HTML entities", () => {
            expect(pageBuilders.escapeHtml(`<b>"A & B"</b>`)).toBe(
                "&lt;b&gt;&quot;A &amp; B&quot;&lt;/b&gt;"
            );
        });

        it("resolves feature type names and falls back to '-'", () => {
            const tReport = createIdentityT();
            expect(
                pageBuilders.resolveFeatureTypeName(undefined, tReport)
            ).toBe("-");
            expect(
                pageBuilders.resolveFeatureTypeName(
                    makeType("t1", "P: Sole Pattern"),
                    tReport
                )
            ).toBe("P: Sole Pattern");
        });

        it("groups paired features by category prefix", () => {
            const pType = makeType("p1", "P: Tread");
            const gType = makeType("g1", "G: Wear");
            const uType = makeType("u1", "U: Cut");
            const pairs = [
                {
                    id: "1",
                    left: new PointMarking(1, { x: 1, y: 1 }, pType.id),
                    right: new PointMarking(1, { x: 2, y: 2 }, pType.id),
                },
                {
                    id: "2",
                    left: new PointMarking(2, { x: 3, y: 3 }, gType.id),
                    right: new PointMarking(2, { x: 4, y: 4 }, gType.id),
                },
                {
                    id: "3",
                    left: new PointMarking(3, { x: 5, y: 5 }, uType.id),
                    right: new PointMarking(3, { x: 6, y: 6 }, uType.id),
                },
            ];

            const patternMap = pageBuilders.groupPairedByPrefix(
                pairs,
                [pType, gType, uType],
                "P:"
            );
            expect(patternMap.size).toBe(1);
            expect(patternMap.get("p1")?.pairs).toHaveLength(1);
        });
    });

    describe("comparison-pages", () => {
        it("renders calibrated distances in millimetres and includes plot page when plotDataUrl is present", () => {
            const tReport = createIdentityT();
            const tKeywords =
                createIdentityT() as unknown as import("i18next").TFunction<"keywords">;
            const run = makeComparisonRun();

            const pages = comparisonPages.createComparisonPages(
                run,
                6,
                "rep-123",
                tReport,
                tKeywords
            );

            expect(pages).toHaveLength(2);
            expect(pages[0]?.innerHTML).toContain("20.0 mm");
            expect(pages[0]?.innerHTML).toContain("50.0 mm");
            expect(pages[0]?.innerHTML).toContain("shoeprintr 0.2.0 / R 4.4.0");
            expect(pages[1]?.querySelector("img")?.getAttribute("src")).toBe(
                TINY_PNG_DATA_URL
            );
        });

        it("renders unitless distances and scale warning when uncalibrated, and omits plot page when plotDataUrl is null", () => {
            const tReport = createIdentityT();
            const tKeywords =
                createIdentityT() as unknown as import("i18next").TFunction<"keywords">;
            const run = makeComparisonRun({
                plotDataUrl: null,
                scaleWarning: "Shoeprint comparison scale warning",
            });

            const pages = comparisonPages.createComparisonPages(
                run,
                6,
                "rep-456",
                tReport,
                tKeywords
            );

            expect(pages).toHaveLength(1);
            expect(pages[0]?.innerHTML).not.toContain("20.0 mm");
            expect(pages[0]?.innerHTML).toContain("48.0");
            expect(pages[0]?.innerHTML).toContain(
                "Shoeprint comparison scale warning"
            );
        });
    });

    describe("callout-placement", () => {
        it("returns a PNG data URL for both empty and populated feature sets", async () => {
            const emptyUrl = await calloutPlacement.createOverviewCalloutImage(
                TINY_PNG_BYTES,
                [],
                "#cc0000"
            );
            expect(emptyUrl).toBe(TINY_PNG_DATA_URL);

            const features = [
                new PointMarking(1, { x: 50, y: 50 }, "u1"),
                new PointMarking(2, { x: 55, y: 52 }, "u1"),
                new PointMarking(3, { x: 350, y: 250 }, "u1"),
            ];
            const populatedUrl =
                await calloutPlacement.createOverviewCalloutImage(
                    TINY_PNG_BYTES,
                    features,
                    "#2ecc71"
                );
            expect(populatedUrl).toBe(TINY_PNG_DATA_URL);
        });
    });

    describe("generateShoeprintReportPdfWithDialog", () => {
        const baseOptions = {
            reportDateTime: "09.12.2026 - 12:00:00",
            reportLanguage: "pl",
            performedBy: "Jan Kowalski",
            department: "Traseologia",
            addressLines: ["ul. Miła 1"],
            uniqueColor: "green" as const,
            reportTitle: "Custom Shoeprint Report",
            includeComparison: true,
        };

        it("rejects when working mode is not SHOEPRINT", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});
            mockWorkingModeState.workingMode = WORKING_MODE.FINGERPRINT;

            await expect(
                shoeprintReport.generateShoeprintReportPdfWithDialog(
                    baseOptions
                )
            ).rejects.toThrow(
                "Report failed at check-working-mode: Report generation is available only for shoeprints."
            );
            consoleErrorSpy.mockRestore();
        });

        it("generates full shoeprint PDF with P:, G:, U: features and comparison pages", async () => {
            mockViewports.left = {
                children: [makeMockSprite("left-shoe.png", "C:/left-shoe.png")],
            };
            mockViewports.right = {
                children: [
                    makeMockSprite("right-shoe.png", "C:/right-shoe.png"),
                ],
            };

            const pType = makeType("p1", "P: Sole");
            const gType = makeType("g1", "G: Heel wear");
            const uType = makeType("u1", "U: Cut");
            mockMarkingTypesState.types = [pType, gType, uType];

            mockMarkingsByCanvas.left = [
                new PointMarking(1, { x: 50, y: 50 }, pType.id),
                new PointMarking(2, { x: 100, y: 100 }, gType.id),
                new PointMarking(3, { x: 150, y: 150 }, uType.id),
            ];
            mockMarkingsByCanvas.right = [
                new PointMarking(1, { x: 55, y: 55 }, pType.id),
                new PointMarking(2, { x: 105, y: 105 }, gType.id),
                new PointMarking(3, { x: 155, y: 155 }, uType.id),
            ];
            mockComparisonState.run = makeComparisonRun();

            await shoeprintReport.generateShoeprintReportPdfWithDialog(
                baseOptions
            );

            expect(saveMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultPath: expect.stringMatching(
                        /^shoeprint-report-[a-f0-9]{32}\.pdf$/
                    ),
                })
            );
            expect(writeFileMock).toHaveBeenCalledTimes(1);
            const [, pdfBytes] = writeFileMock.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            // 1 cover + 4 figures + 1 P: page + 1 G: page + 1 U: overview + 1 U: details + 2 comparison pages = 11 pages
            expect(pdf.getPageCount()).toBe(11);
        });

        it("includes 'no unique features' page when there are no U: markings", async () => {
            mockViewports.left = {
                children: [makeMockSprite("left-shoe.png", "C:/left-shoe.png")],
            };
            mockViewports.right = {
                children: [
                    makeMockSprite("right-shoe.png", "C:/right-shoe.png"),
                ],
            };
            const pType = makeType("p1", "P: Sole");
            mockMarkingTypesState.types = [pType];
            mockMarkingsByCanvas.left = [
                new PointMarking(1, { x: 50, y: 50 }, pType.id),
            ];
            mockMarkingsByCanvas.right = [
                new PointMarking(1, { x: 55, y: 55 }, pType.id),
            ];

            await shoeprintReport.generateShoeprintReportPdfWithDialog({
                ...baseOptions,
                includeComparison: false,
            });

            const [, pdfBytes] = writeFileMock.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            // 1 cover + 4 figures + 1 P: page + 1 no-unique page = 7 pages
            expect(pdf.getPageCount()).toBe(7);
        });
    });
});
