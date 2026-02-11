import Event from "../core/events/event";
import EventType from "../core/events/eventType";

class FrameRenderEvent extends Event {
  #xrGpuBinding: any;
  #referenceSpace: XRReferenceSpace | XRBoundedReferenceSpace;
  #projectionLayer: any;
  #frameData: XRFrame;
  #pose: XRViewerPose;

  #frame: number;
  #deltaTime: number;
  #avgFps: number;
  #onePercentLowFps: number;

  #x: number;
  #y: number;
  #width: number;
  #height: number;
  #vrViewProjectionMatrixOffset: number;

  #commandEncoder: GPUCommandEncoder;
  #primaryColorTexture: GPUTextureView;
  #primaryDepthTexture: GPUTextureView;

  get xrGpuBinding() { return this.#xrGpuBinding; }
  get referenceSpace() { return this.#referenceSpace; }
  get projectionLayer() { return this.#projectionLayer; }
  get frameData() { return this.#frameData; }
  get pose() { return this.#pose; }

  get frame() { return this.#frame; }
  get deltaTime() { return this.#deltaTime; }
  get avgFps() { return this.#avgFps; }
  get onePercentLowFps() { return this.#onePercentLowFps; }

  get x() { return this.#x; }
  get y() { return this.#y; }
  get width() { return this.#width; }
  get height() { return this.#height; }
  get vrViewProjectionMatrixOffset() { return this.#vrViewProjectionMatrixOffset; }

  get commandEncoder() { return this.#commandEncoder; }
  get primaryColorTexture() { return this.#primaryColorTexture; }
  get primaryDepthTexture() { return this.#primaryDepthTexture; }

  constructor(
    xrGpuBinding: any,
    referenceSpace: XRReferenceSpace | XRBoundedReferenceSpace,
    projectionLayer: any,
    frameData: XRFrame,
    pose: XRViewerPose,

    frame: number,
    deltaTime: number,
    avgFps: number,
    onePercentLowFps: number,

    x: number,
    y: number,
    width: number,
    height: number,
    vrViewProjectionMatrixOffset: number,

    commandEncoder: GPUCommandEncoder,

    primaryColorTexture: GPUTextureView,
    primaryDepthTexture: GPUTextureView,
  ) {
    super(EventType.FrameRenderEvent);
    this.#xrGpuBinding = xrGpuBinding;
    this.#referenceSpace = referenceSpace;
    this.#projectionLayer = projectionLayer;
    this.#frameData = frameData;
    this.#pose = pose;

    this.#frame = frame;
    this.#deltaTime = deltaTime;
    this.#avgFps = avgFps;
    this.#onePercentLowFps = onePercentLowFps;

    this.#x = x;
    this.#y = y;
    this.#width = width;
    this.#height = height;
    this.#vrViewProjectionMatrixOffset = vrViewProjectionMatrixOffset;

    this.#commandEncoder = commandEncoder;
    this.#primaryColorTexture = primaryColorTexture;
    this.#primaryDepthTexture = primaryDepthTexture;
  }
}

export default FrameRenderEvent;
