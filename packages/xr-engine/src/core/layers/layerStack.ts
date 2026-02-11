import Layer from "./layer";

import { unknownToError } from "../utils";

import Event from "../events/event";
import EventDispatcher from "../events/eventDispatcher";

class LayerStack extends EventDispatcher {
  #layers: Layer[];
  #handleError: (error: Error) => void;

  constructor(handleError: (error: Error) => void) {
    super();
    this.#layers = [];
    this.#handleError = handleError;
  }

  async pushLayer(layer: Layer): Promise<void> {
    this.#layers.push(layer);
    await layer.onAttach();
  }

  async popLayer(layer?: Layer): Promise<void> {
    if (!layer) {
      const topLayer = this.#layers.pop();
      if (topLayer) {
        await topLayer.onDetach();
      }
      return;
    }
    const index = this.#layers.indexOf(layer);
    if (index !== -1) {
      this.#layers.splice(index, 1);
      await layer.onDetach();
    }
  }

  async onUpdate(frameData: XRFrame, pose: XRViewerPose, frame: number, deltaTime: number, avgFps: number, onePercentLowFps: number): Promise<void> {
    // Iterate in reverse order from top to bottom
    for (let i = this.#layers.length - 1; i >= 0; --i) {
      const layer = this.#layers[i];
      await layer.onUpdate(frameData, pose, frame, deltaTime, avgFps, onePercentLowFps);
    }
  }

  async onDetach(): Promise<void> {
    for (const layer of this.#layers) {
      await layer.onDetach();
    }
  }

  dispatch(event: Event): void {
    try {
      // Iterate in reverse order from top to bottom
      for (let i = this.#layers.length - 1; i >= 0; --i) {
        const layer = this.#layers[i];
        layer.onEvent(event);
        if (event.isConsumed) {
          break;
        }
      }
    } catch (ex) {
      const error = unknownToError(ex);
      this.#handleError(error);
    }
  }
}

export default LayerStack;
