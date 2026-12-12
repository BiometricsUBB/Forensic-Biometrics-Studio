import { formatReportDateTime, toDataUrl } from "@/lib/report/report-utils";

const simulateAsyncExport = (
    payload: Uint8Array,
    fileName: string,
    delayMs = 10
) =>
    new Promise<string>((resolve, reject) => {
        setTimeout(() => {
            toDataUrl(payload, fileName).then(resolve, reject);
        }, delayMs);
    });

describe("Report export async behavior", () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it("generates data URL for PNG report asset", async () => {
        const bytes = new Uint8Array([137, 80, 78, 71]);
        const url = await toDataUrl(bytes, "sample.png");
        expect(url).toMatch(/^data:image\/png;base64,/);
    });

    it("resolves exported report preview asynchronously", async () => {
        const bytes = new Uint8Array([1, 2, 3, 4]);
        const result = await simulateAsyncExport(bytes, "evidence.jpg", 10);

        expect(result.startsWith("data:image/jpeg;base64,")).toBe(true);
    });

    it("formats current timestamp consistently within the same second across an async step", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 11, 9, 13, 56, 5, 100));

        const startedAt = formatReportDateTime(new Date());

        const stepPromise = new Promise<void>(resolve => {
            setTimeout(resolve, 250);
        });
        jest.advanceTimersByTime(250);
        await stepPromise;

        const finishedAt = formatReportDateTime(new Date());
        expect(startedAt).toBe("09.12.2026 - 13:56:05");
        expect(finishedAt).toBe(startedAt);
    });
});
