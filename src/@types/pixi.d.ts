import type { DisplayObjectEvents, utils } from "pixi.js";
import type { FitEvent } from "@/components/pixi/canvas/utils/fit-viewport";

declare global {
    namespace GlobalMixins {
        interface Sprite {
            hash?: string;
            path?: string | null;
        }
    }
}

declare module "pixi-viewport/dist/Viewport" {
    interface Viewport {
        emit(event: "moved", data: FitEvent): boolean;
        emit<T extends utils.EventEmitter.EventNames<DisplayObjectEvents>>(
            event: T,
            ...args: utils.EventEmitter.EventArgs<DisplayObjectEvents, T>
        ): boolean;
    }
}
