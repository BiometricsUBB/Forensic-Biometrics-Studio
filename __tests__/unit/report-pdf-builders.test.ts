import { PDFDocument } from "pdf-lib";
import { WORKING_MODE } from "@/views/selectMode";
import { MARKING_CLASS } from "@/lib/markings/MARKING_CLASS";
import { PointMarking } from "@/lib/markings/PointMarking";
import { RayMarking } from "@/lib/markings/RayMarking";
import { PolygonMarking } from "@/lib/markings/PolygonMarking";
import { LineSegmentMarking } from "@/lib/markings/LineSegmentMarking";
import { SIGNATURE_TYPE_NAME } from "@/lib/signature/signature-constants";
import { md5String } from "@/lib/report/report-utils";
import {
    TINY_PNG_BYTES,
    createIdentityT,
    createMockCanvasElement,
    createPixiMock,
    installReportDomMocks,
    makeMockSprite,
} from "../helpers/reportTestUtils";

type MarkingType = import("@/lib/markings/MarkingType").MarkingType;
type ImageMeta = import("@/lib/report/generate-report-pdf").ImageMeta;

type ReportPdfModule = typeof import("@/lib/report/generate-report-pdf");
type SignatureReportModule =
    typeof import("@/lib/report/generate-signature-report-pdf");

const REPORT_DATE_TIME = "09.12.2026 - 12:00:00";

describe("generate-report-pdf helpers and PDF export", () => {
    let restoreDomMocks: () => void;
    let html2canvasMock: jest.Mock;
    let saveMock: jest.Mock;
    let readFileMock: jest.Mock;
    let writeFileMock: jest.Mock;
    let getVersionMock: jest.Mock;
    let invokeMock: jest.Mock;
    let i18nMock: {
        language: string;
        changeLanguage: jest.Mock;
        loadNamespaces: jest.Mock;
        getFixedT: jest.Mock;
    };

    let mockWorkingModeState = { workingMode: WORKING_MODE.FINGERPRINT };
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

    let reportPdf: ReportPdfModule;
    let signatureReport: SignatureReportModule;

    beforeEach(() => {
        jest.resetModules();
        restoreDomMocks = installReportDomMocks({ width: 400, height: 300 });

        html2canvasMock = jest.fn(async (page: HTMLElement) => {
            const isLandscape = page.classList.contains("landscape");
            return createMockCanvasElement(
                isLandscape ? 1123 : 794,
                isLandscape ? 794 : 1123
            );
        });
        saveMock = jest.fn(async () => "C:/tmp/report.pdf");
        readFileMock = jest.fn(async () => TINY_PNG_BYTES);
        writeFileMock = jest.fn(async () => undefined);
        getVersionMock = jest.fn(async () => "0.6.12");
        invokeMock = jest.fn(async () => "MACHINE-XYZ");

        i18nMock = {
            language: "en",
            changeLanguage: jest.fn(async (lang: string) => {
                i18nMock.language = lang;
            }),
            loadNamespaces: jest.fn(async () => undefined),
            getFixedT: jest.fn(() => createIdentityT()),
        };

        mockWorkingModeState = { workingMode: WORKING_MODE.FINGERPRINT };
        mockGlobalSettingsState = {
            settings: {
                language: "en",
                report: {
                    performedBy: "Default Expert",
                    department: "Forensic Lab",
                    addressLine1: "Line 1",
                    addressLine2: "Line 2",
                    addressLine3: "",
                    addressLine4: "",
                },
            },
        };
        mockMarkingsByCanvas = { left: [], right: [] };
        mockMarkingTypesState = { types: [] };
        mockViewports = { left: null, right: null };

        jest.doMock("html2canvas", () => ({
            __esModule: true,
            default: html2canvasMock,
        }));
        jest.doMock("@tauri-apps/plugin-dialog", () => ({
            save: saveMock,
        }));
        jest.doMock("@tauri-apps/plugin-fs", () => ({
            readFile: readFileMock,
            writeFile: writeFileMock,
        }));
        jest.doMock("@tauri-apps/api/app", () => ({
            getVersion: getVersionMock,
        }));
        jest.doMock("@tauri-apps/api/core", () => ({
            invoke: invokeMock,
        }));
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
        jest.doMock("@/lib/stores/Tracing/Tracing.store", () => ({
            TracingStore: () => ({
                getState: () => ({ paths: [] }),
            }),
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

        reportPdf =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/generate-report-pdf") as ReportPdfModule;
        signatureReport =
            // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
            require("@/lib/report/generate-signature-report-pdf") as SignatureReportModule;
    });

    afterEach(() => {
        restoreDomMocks();
        document.body.innerHTML = "";
    });

    describe("escapeHtml", () => {
        it("escapes HTML special characters", () => {
            expect(reportPdf.escapeHtml(`<script>"a" & 'b'</script>`)).toBe(
                "&lt;script&gt;&quot;a&quot; &amp; &#039;b&#039;&lt;/script&gt;"
            );
        });
    });

    describe("getSystemId", () => {
        it("returns machine id from Tauri invoke", async () => {
            await expect(reportPdf.getSystemId()).resolves.toBe("MACHINE-XYZ");
        });

        it("falls back to 'unknown' when invoke returns empty or throws", async () => {
            invokeMock.mockResolvedValueOnce("");
            await expect(reportPdf.getSystemId()).resolves.toBe("unknown");

            invokeMock.mockRejectedValueOnce(new Error("IPC error"));
            await expect(reportPdf.getSystemId()).resolves.toBe("unknown");
        });
    });

    describe("getImageMeta", () => {
        it("reads image bytes, dimensions, and MD5 checksum from sprite path", async () => {
            const sprite = makeMockSprite("left.png", "C:/images/left.png");
            const meta = await reportPdf.getImageMeta(sprite);

            expect(readFileMock).toHaveBeenCalledWith("C:/images/left.png");
            expect(meta.name).toBe("left.png");
            expect(meta.width).toBe(400);
            expect(meta.height).toBe(300);
            expect(meta.sizeBytes).toBe(TINY_PNG_BYTES.byteLength);
            expect(meta.checksum).toMatch(/^[a-f0-9]{32}$/);
        });

        it("throws when sprite has no path", async () => {
            const sprite = makeMockSprite("missing.png");
            await expect(reportPdf.getImageMeta(sprite)).rejects.toThrow(
                "Missing image path for report generation."
            );
        });
    });

    describe("DOM builders", () => {
        it("builds root, page, styles, footer, and figure page elements", () => {
            const tReport = createIdentityT();
            const root = reportPdf.createReportRoot();
            const page = reportPdf.createPage();
            const style = reportPdf.createStyles();
            const footer = reportPdf.createFooter(3, "abc123", tReport);
            const figurePage = reportPdf.createFigurePage(
                "Figure 1",
                "data:image/png;base64,AAA",
                "Image 1",
                2,
                "abc123",
                tReport
            );

            expect(root.className).toBe("report-root");
            expect(page.className).toBe("report-page");
            expect(style.textContent).toContain(
                ".report-page { width: 794px; height: 1123px; }"
            );
            expect(footer).toContain("Page 3");
            expect(footer).toContain("abc123");
            expect(figurePage.querySelector("img")?.getAttribute("src")).toBe(
                "data:image/png;base64,AAA"
            );
            expect(figurePage.textContent).toContain("Figure 1");
        });
    });

    describe("buildReportIdentity", () => {
        const leftMeta: ImageMeta = {
            name: "left.png",
            width: 400,
            height: 300,
            sizeBytes: 120,
            checksum: "leftmd5",
            bytes: TINY_PNG_BYTES,
        };
        const rightMeta: ImageMeta = {
            name: "right.png",
            width: 400,
            height: 300,
            sizeBytes: 240,
            checksum: "rightmd5",
            bytes: TINY_PNG_BYTES,
        };

        it("computes deterministic MD5 reportId and decodes unicode escapes", async () => {
            const identity = await reportPdf.buildReportIdentity(
                {
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "Jan \\u0141ukasiewicz",
                    department: "Wydzia\\u0142 Bada\\u0144",
                    addressLines: ["  ul. Mi\\u0142a 1  ", "", "   "],
                },
                leftMeta,
                rightMeta
            );

            const expectedId = md5String(
                "09.12.2026 - 12:00:00|120|leftmd5|240|rightmd5|MACHINE-XYZ"
            );
            expect(identity.reportId).toBe(expectedId);
            expect(identity.performedBy).toBe("Jan Łukasiewicz");
            expect(identity.department).toBe("Wydział Badań");
            expect(identity.address).toEqual(["ul. Miła 1"]);
            expect(identity.appVersion).toBe("0.6.12");
        });

        it("falls back to GlobalSettingsStore report defaults when options are blank", async () => {
            const identity = await reportPdf.buildReportIdentity(
                {
                    reportDateTime: REPORT_DATE_TIME,
                    performedBy: "   ",
                    department: "",
                    addressLines: [],
                },
                leftMeta,
                rightMeta
            );

            expect(identity.performedBy).toBe("Default Expert");
            expect(identity.department).toBe("Forensic Lab");
            expect(identity.address).toEqual(["Line 1", "Line 2"]);
        });
    });

    describe("renderPagesToPdf", () => {
        it("renders HTML pages into a valid multi-page PDF and writes it to disk", async () => {
            const root = reportPdf.createReportRoot();
            const page1 = reportPdf.createPage();
            const page2 = reportPdf.createPage();
            page1.textContent = "Cover";
            page2.textContent = "Details";

            await reportPdf.renderPagesToPdf(
                root,
                [page1, page2],
                "Save PDF",
                "out.pdf"
            );

            expect(saveMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: "Save PDF",
                    defaultPath: "out.pdf",
                })
            );
            expect(writeFileMock).toHaveBeenCalledTimes(1);
            const [writtenPath, writtenBytes] = writeFileMock.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            expect(writtenPath).toBe("C:/tmp/report.pdf");
            expect(writtenBytes).toBeInstanceOf(Uint8Array);

            const header = Buffer.from(writtenBytes.slice(0, 5)).toString(
                "ascii"
            );
            expect(header).toBe("%PDF-");

            const loadedPdf = await PDFDocument.load(writtenBytes);
            expect(loadedPdf.getPageCount()).toBe(2);
            expect(document.body.contains(root)).toBe(false);
        });

        it("skips writeFile when user cancels the save dialog and still removes root", async () => {
            saveMock.mockResolvedValueOnce(null);
            const root = reportPdf.createReportRoot();
            const page = reportPdf.createPage();

            await reportPdf.renderPagesToPdf(
                root,
                [page],
                "Save PDF",
                "cancelled.pdf"
            );

            expect(writeFileMock).not.toHaveBeenCalled();
            expect(document.body.contains(root)).toBe(false);
        });

        it("cleans up root DOM node even if html2canvas rejects", async () => {
            html2canvasMock.mockRejectedValueOnce(new Error("canvas failure"));
            const root = reportPdf.createReportRoot();
            const page = reportPdf.createPage();

            await expect(
                reportPdf.renderPagesToPdf(root, [page], "Save PDF", "fail.pdf")
            ).rejects.toThrow("canvas failure");
            expect(document.body.contains(root)).toBe(false);
        });
    });

    describe("generateReportPdfWithDialog", () => {
        const baseOptions = {
            includeMatchedOnly: true,
            reportDateTime: REPORT_DATE_TIME,
            reportLanguage: "pl",
            performedBy: "Jan Kowalski",
            department: "Lab",
            addressLines: ["ul. Testowa 1"],
            selectedLabels: [1, 2],
        };

        it("rejects unsupported working mode (SHOEPRINT)", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});
            mockWorkingModeState.workingMode = WORKING_MODE.SHOEPRINT;

            await expect(
                reportPdf.generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow("Report failed at check-working-mode");
            consoleErrorSpy.mockRestore();
        });

        it("rejects when viewports are not ready", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});

            await expect(
                reportPdf.generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow(
                "Report failed at get-sprites: Viewports are not ready."
            );
            consoleErrorSpy.mockRestore();
        });

        it("rejects when sprites are missing", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});
            mockViewports.left = { children: [] };
            mockViewports.right = { children: [] };

            await expect(
                reportPdf.generateReportPdfWithDialog(baseOptions)
            ).rejects.toThrow("Report failed at get-sprites");
            consoleErrorSpy.mockRestore();
        });

        it("generates a complete fingerprint PDF and restores i18n language", async () => {
            const leftSprite = makeMockSprite("left.png", "C:/left.png");
            const rightSprite = makeMockSprite("right.png", "C:/right.png");
            mockViewports.left = { children: [leftSprite] };
            mockViewports.right = { children: [rightSprite] };

            const rayType: MarkingType = {
                id: "type-ray",
                name: "ridgeending",
                displayName: "Ridge Ending",
                markingClass: MARKING_CLASS.RAY,
                backgroundColor: "#ff0000",
                textColor: "#ffffff",
                size: 10,
                category: WORKING_MODE.FINGERPRINT,
            };
            mockMarkingTypesState.types = [rayType];

            mockMarkingsByCanvas.left = [
                new RayMarking(1, { x: 100, y: 100 }, rayType.id, 0.2, ["m-1"]),
                new PointMarking(2, { x: 150, y: 150 }, rayType.id, ["m-2"]),
            ];
            mockMarkingsByCanvas.right = [
                new RayMarking(1, { x: 110, y: 105 }, rayType.id, 0.8, ["m-1"]),
                new PointMarking(2, { x: 160, y: 155 }, rayType.id, ["m-2"]),
            ];

            await reportPdf.generateReportPdfWithDialog(baseOptions);

            expect(writeFileMock).toHaveBeenCalledTimes(1);
            const [, pdfBytes] = writeFileMock.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            // 1 cover + 4 figures + 1 landscape overview + 1 detail page = 7 pages
            expect(pdf.getPageCount()).toBe(7);
            expect(i18nMock.changeLanguage).toHaveBeenCalledWith("pl");
            expect(i18nMock.language).toBe("en");
        });
    });

    describe("generateSignatureReportPdfWithDialog", () => {
        const sigOptions = {
            reportDateTime: REPORT_DATE_TIME,
            reportLanguage: "en",
            performedBy: "Expert",
            department: "Graphology",
            addressLines: ["Warsaw"],
        };

        it("rejects when working mode is not SIGNATURE", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});
            mockWorkingModeState.workingMode = WORKING_MODE.FINGERPRINT;

            await expect(
                signatureReport.generateSignatureReportPdfWithDialog(sigOptions)
            ).rejects.toThrow("Report failed at check-working-mode");
            consoleErrorSpy.mockRestore();
        });

        it("rejects when signature outlines are missing", async () => {
            const consoleErrorSpy = jest
                .spyOn(console, "error")
                .mockImplementation(() => {});
            mockWorkingModeState.workingMode = WORKING_MODE.SIGNATURE;
            mockViewports.left = {
                children: [makeMockSprite("sigA.png", "C:/sigA.png")],
            };
            mockViewports.right = {
                children: [makeMockSprite("sigB.png", "C:/sigB.png")],
            };

            await expect(
                signatureReport.generateSignatureReportPdfWithDialog(sigOptions)
            ).rejects.toThrow("Report failed at compute-params");
            consoleErrorSpy.mockRestore();
        });

        it("generates signature PDF including rank correlation page when segment counts match (>=5)", async () => {
            mockWorkingModeState.workingMode = WORKING_MODE.SIGNATURE;
            mockViewports.left = {
                children: [makeMockSprite("sigA.png", "C:/sigA.png")],
            };
            mockViewports.right = {
                children: [makeMockSprite("sigB.png", "C:/sigB.png")],
            };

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
            const w2Type: MarkingType = {
                id: "sig-w2",
                name: SIGNATURE_TYPE_NAME.W2,
                displayName: "W2",
                markingClass: MARKING_CLASS.LINE_SEGMENT,
                backgroundColor: "#ff00ff",
                textColor: "#ffffff",
                size: 8,
                category: WORKING_MODE.SIGNATURE,
            };
            mockMarkingTypesState.types = [outlineType, w1Type, w2Type];

            const pentagonA = [
                { x: 0, y: 0 },
                { x: 120, y: 0 },
                { x: 150, y: 60 },
                { x: 80, y: 110 },
                { x: 10, y: 70 },
            ];
            const pentagonB = [
                { x: 0, y: 0 },
                { x: 115, y: 0 },
                { x: 145, y: 55 },
                { x: 75, y: 105 },
                { x: 12, y: 65 },
            ];

            mockMarkingsByCanvas.left = [
                new PolygonMarking(
                    1,
                    { x: 0, y: 0 },
                    outlineType.id,
                    pentagonA
                ),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 150,
                    y: 0,
                }),
                new LineSegmentMarking(3, { x: 0, y: 0 }, w2Type.id, {
                    x: 0,
                    y: 110,
                }),
            ];
            mockMarkingsByCanvas.right = [
                new PolygonMarking(
                    1,
                    { x: 0, y: 0 },
                    outlineType.id,
                    pentagonB
                ),
                new LineSegmentMarking(2, { x: 0, y: 0 }, w1Type.id, {
                    x: 145,
                    y: 0,
                }),
                new LineSegmentMarking(3, { x: 0, y: 0 }, w2Type.id, {
                    x: 0,
                    y: 105,
                }),
            ];

            await signatureReport.generateSignatureReportPdfWithDialog(
                sigOptions
            );

            expect(saveMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultPath: expect.stringMatching(
                        /^signature-report-[a-f0-9]{32}\.pdf$/
                    ),
                })
            );
            expect(writeFileMock).toHaveBeenCalledTimes(1);
            const [, pdfBytes] = writeFileMock.mock.calls[0] as [
                string,
                Uint8Array,
            ];
            const pdf = await PDFDocument.load(pdfBytes);
            // 1 cover + 1 summary + 1 rank correlation (N=5) + 2 figure pages = 5 pages
            expect(pdf.getPageCount()).toBe(5);
        });
    });
});
