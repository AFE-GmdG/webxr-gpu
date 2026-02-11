import Event from "../events/event";

abstract class Layer {
  abstract onAttach(): Promise<void>;
  abstract onDetach(): Promise<void>;
  abstract onUpdate(frameData: XRFrame, pose: XRViewerPose, frame: number, deltaTime: number, avgFps: number, onePercentLowFps: number): Promise<void>;
  abstract onEvent(event: Event): void;
}

export default Layer;
