import * as nodeCrypto from "node:crypto";
import { PointMarking } from "@/lib/markings/PointMarking";
import {
    MAX_REPORT_FEATURES,
    clamp,
    formatBytes,
    formatReportDateTime,
    getMatchedFeatures,
    getMimeTypeFromName,
    getPairedByLabel,
    md5Bytes,
    md5String,
    sha256Bytes,
    toBlobBytes,
    toDataUrl,
} from "@/lib/report/report-utils";

const makePoint = (label: number, ids: string[] = []): PointMarking =>
    new PointMarking(label, { x: label * 10, y: label * 20 }, "type-1", ids);

describe("report-utils", () => {
    describe("getMatchedFeatures", () => {
        it("matches features sharing an id, deduplicates pairs, and sorts by left label", () => {
            const left = [
                makePoint(5, ["id-b", "id-b-dup"]),
                makePoint(2, ["id-a"]),
                makePoint(9, ["unmatched"]),
            ];
            const right = [
                makePoint(10, ["id-a"]),
                makePoint(20, ["id-b", "id-b-dup"]),
                makePoint(30, ["other"]),
            ];

            const matched = getMatchedFeatures(left, right);

            expect(matched).toHaveLength(2);
            expect(matched[0]?.left.label).toBe(2);
            expect(matched[0]?.right.label).toBe(10);
            expect(matched[0]?.id).toBe("id-a");
            expect(matched[1]?.left.label).toBe(5);
            expect(matched[1]?.right.label).toBe(20);
            expect(matched[1]?.id).toBe("id-b");
        });

        it("returns an empty array when there are no shared ids or inputs are empty", () => {
            expect(getMatchedFeatures([], [])).toEqual([]);
            expect(
                getMatchedFeatures([makePoint(1, [])], [makePoint(1, ["x"])])
            ).toEqual([]);
        });
    });

    describe("getPairedByLabel", () => {
        it("pairs markings with identical labels and sorts ascending by label", () => {
            const left = [
                makePoint(4, ["id-4"]),
                makePoint(1, []),
                makePoint(7, ["only-left"]),
            ];
            const right = [
                makePoint(1, ["r-1"]),
                makePoint(4, ["r-4"]),
                makePoint(9, ["only-right"]),
            ];

            const pairs = getPairedByLabel(left, right);

            expect(pairs).toHaveLength(2);
            expect(pairs[0]?.left.label).toBe(1);
            expect(pairs[0]?.right.label).toBe(1);
            expect(typeof pairs[0]?.id).toBe("string");
            expect(pairs[0]?.id.length).toBeGreaterThan(0);
            expect(pairs[1]?.left.label).toBe(4);
            expect(pairs[1]?.right.label).toBe(4);
            expect(pairs[1]?.id).toBe("id-4");
        });
    });

    describe("constants and numeric helpers", () => {
        it("exposes MAX_REPORT_FEATURES as 24", () => {
            expect(MAX_REPORT_FEATURES).toBe(24);
        });

        it("clamps values within [min, max]", () => {
            expect(clamp(5, 0, 10)).toBe(5);
            expect(clamp(-3, 0, 10)).toBe(0);
            expect(clamp(42, 0, 10)).toBe(10);
            expect(clamp(-5, -10, -2)).toBe(-5);
        });
    });

    describe("formatReportDateTime", () => {
        it("formats single-digit date and time components with leading zeros", () => {
            const date = new Date(2026, 0, 5, 4, 7, 9);
            expect(formatReportDateTime(date)).toBe("05.01.2026 - 04:07:09");
        });

        it("formats double-digit date and time components accurately", () => {
            const date = new Date(2026, 11, 31, 23, 59, 58);
            expect(formatReportDateTime(date)).toBe("31.12.2026 - 23:59:58");
        });
    });

    describe("formatBytes", () => {
        it("formats bytes, kilobytes, megabytes, and non-finite inputs", () => {
            expect(formatBytes(Number.NaN)).toBe("-");
            expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("-");
            expect(formatBytes(0)).toBe("0 B");
            expect(formatBytes(512)).toBe("512 B");
            expect(formatBytes(1024)).toBe("1.0 KB");
            expect(formatBytes(1536)).toBe("1.5 KB");
            expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
            expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.50 MB");
        });
    });

    describe("getMimeTypeFromName", () => {
        it("detects supported image MIME types case-insensitively and falls back for unknown extensions", () => {
            expect(getMimeTypeFromName("trace.png")).toBe("image/png");
            expect(getMimeTypeFromName("TRACE.PNG")).toBe("image/png");
            expect(getMimeTypeFromName("photo.jpg")).toBe("image/jpeg");
            expect(getMimeTypeFromName("photo.JPEG")).toBe("image/jpeg");
            expect(getMimeTypeFromName("scan.webp")).toBe("image/webp");
            expect(getMimeTypeFromName("anim.gif")).toBe("image/gif");
            expect(getMimeTypeFromName("raw.bmp")).toBe("image/bmp");
            expect(getMimeTypeFromName("archive.bin")).toBe(
                "application/octet-stream"
            );
        });
    });

    describe("binary and hashing helpers", () => {
        it("toBlobBytes returns an independent copy of the byte array", () => {
            const source = new Uint8Array([10, 20, 30]);
            const copy = toBlobBytes(source);

            expect(Array.from(copy)).toEqual([10, 20, 30]);
            source[0] = 99;
            expect(copy[0]).toBe(10);
        });

        it("toDataUrl encodes bytes with the MIME type inferred from filename", async () => {
            const bytes = new Uint8Array([65, 66, 67]); // "ABC" -> "QUJD"
            const pngUrl = await toDataUrl(bytes, "sample.png");
            const webpUrl = await toDataUrl(bytes, "sample.webp");

            expect(pngUrl).toBe("data:image/png;base64,QUJD");
            expect(webpUrl).toBe("data:image/webp;base64,QUJD");
        });

        it("md5String and md5Bytes produce standard MD5 digests including subarray views", () => {
            expect(md5String("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
            expect(md5String("abc")).toBe("900150983cd24fb0d6963f7d28e17f72");

            // Buffer containing "XXabcYY"; subarray(2, 5) is "abc"
            const backing = new Uint8Array([88, 88, 97, 98, 99, 89, 89]);
            const view = backing.subarray(2, 5);
            expect(md5Bytes(view)).toBe("900150983cd24fb0d6963f7d28e17f72");
        });

        it("sha256Bytes produces standard SHA-256 hex digest", async () => {
            const originalSubtle = global.crypto.subtle;
            if (!originalSubtle) {
                Object.defineProperty(global.crypto, "subtle", {
                    value: nodeCrypto.webcrypto.subtle,
                    configurable: true,
                });
            }

            try {
                const abc = new Uint8Array([97, 98, 99]);
                const digest = await sha256Bytes(abc);
                expect(digest).toBe(
                    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
                );
            } finally {
                if (!originalSubtle) {
                    Object.defineProperty(global.crypto, "subtle", {
                        value: originalSubtle,
                        configurable: true,
                    });
                }
            }
        });
    });
});
