/* eslint-disable max-classes-per-file */
import * as nodeCrypto from "node:crypto";

/**
 * Valid 1x1 white PNG image as a base64 data URL (accepted by pdf-lib embedPng).
 */
export const TINY_PNG_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

export const TINY_PNG_BYTES = new Uint8Array(
    Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
        "base64"
    )
);

export const createMockCanvasElement = (
    width = 100,
    height = 100
): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    Object.defineProperty(canvas, "toDataURL", {
        value: jest.fn(() => TINY_PNG_DATA_URL),
        configurable: true,
    });
    return canvas;
};

export const createMock2dContext = (): CanvasRenderingContext2D =>
    ({
        fillStyle: "#ffffff",
        strokeStyle: "#000000",
        lineWidth: 1,
        font: "12px Arial",
        textAlign: "center",
        textBaseline: "middle",
        fillRect: jest.fn(),
        strokeRect: jest.fn(),
        drawImage: jest.fn(),
        translate: jest.fn(),
        rotate: jest.fn(),
        setTransform: jest.fn(),
        beginPath: jest.fn(),
        moveTo: jest.fn(),
        lineTo: jest.fn(),
        stroke: jest.fn(),
        arc: jest.fn(),
        fill: jest.fn(),
        fillText: jest.fn(),
    }) as unknown as CanvasRenderingContext2D;

/**
 * Installs jsdom-compatible mocks for HTMLCanvasElement.getContext/toDataURL,
 * createImageBitmap, and Web Crypto subtle (SHA-256).
 * Returns a cleanup function to restore originals.
 */
export const installReportDomMocks = (
    bitmapSize: { width: number; height: number } = { width: 400, height: 300 }
) => {
    const originalCreateImageBitmap = global.createImageBitmap;
    const originalSubtle = global.crypto.subtle;
    const originalImgComplete = Object.getOwnPropertyDescriptor(
        HTMLImageElement.prototype,
        "complete"
    );

    const getContextSpy = jest
        .spyOn(HTMLCanvasElement.prototype, "getContext")
        .mockImplementation(() => createMock2dContext());

    const toDataUrlSpy = jest
        .spyOn(HTMLCanvasElement.prototype, "toDataURL")
        .mockImplementation(() => TINY_PNG_DATA_URL);

    Object.defineProperty(HTMLImageElement.prototype, "complete", {
        get: () => true,
        configurable: true,
    });

    Object.defineProperty(global, "createImageBitmap", {
        value: jest.fn(async () => ({
            width: bitmapSize.width,
            height: bitmapSize.height,
            close: jest.fn(),
        })),
        configurable: true,
        writable: true,
    });

    if (!originalSubtle) {
        Object.defineProperty(global.crypto, "subtle", {
            value: nodeCrypto.webcrypto.subtle,
            configurable: true,
        });
    }

    return () => {
        getContextSpy.mockRestore();
        toDataUrlSpy.mockRestore();
        if (originalImgComplete) {
            Object.defineProperty(
                HTMLImageElement.prototype,
                "complete",
                originalImgComplete
            );
        }
        Object.defineProperty(global, "createImageBitmap", {
            value: originalCreateImageBitmap,
            configurable: true,
            writable: true,
        });
        if (!originalSubtle) {
            Object.defineProperty(global.crypto, "subtle", {
                value: originalSubtle,
                configurable: true,
            });
        }
    };
};

export const createIdentityT = () =>
    ((key: string, opts?: { defaultValue?: string }) =>
        opts?.defaultValue ??
        key) as unknown as import("i18next").TFunction<"report">;

export class MockPixiSprite {
    name: string | null = null;

    path?: string | null;

    position = { set: jest.fn() };
}

export class MockPixiContainer {
    children: unknown[] = [];

    addChild = jest.fn((child: unknown) => {
        this.children.push(child);
        return child;
    });
}

export class MockPixiGraphics {
    alpha = 1;

    lineStyle = jest.fn();

    moveTo = jest.fn();

    lineTo = jest.fn();
}

export class MockPixiApplication {
    stage = new MockPixiContainer();

    renderer = {
        extract: {
            canvas: jest.fn(() => createMockCanvasElement(400, 300)),
        },
    };

    destroy = jest.fn();
}

export const createPixiMock = () => ({
    Sprite: MockPixiSprite,
    Container: MockPixiContainer,
    Graphics: MockPixiGraphics,
    Application: MockPixiApplication,
    Texture: { from: jest.fn(() => ({})) },
    LINE_JOIN: { ROUND: "round" },
    LINE_CAP: { ROUND: "round" },
});

export const makeMockSprite = (name: string, filePath?: string) => {
    const sprite = new MockPixiSprite();
    sprite.name = name;
    if (filePath !== undefined) {
        sprite.path = filePath;
    }
    return sprite as unknown as import("pixi.js").Sprite;
};
