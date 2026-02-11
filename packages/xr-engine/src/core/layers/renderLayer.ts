import Layer from "./layer";

import Event from "../events/event";
import EventDispatcher from "../events/eventDispatcher";

import RendererApi from "../../renderer/api";
import FrameRenderEvent from "../../renderer/frameRenderEvent";

class RenderLayer extends Layer {
  #eventDispatcher: EventDispatcher;
  #rendererApi: RendererApi;
  #xrSession: XRSession | null;

  get xrSession() { return this.#xrSession; }

  constructor(
    eventDispatcher: EventDispatcher,
    rendererApi: RendererApi,
  ) {
    super();
    this.#eventDispatcher = eventDispatcher;
    this.#rendererApi = rendererApi;
    this.#xrSession = null;
  }

  async onAttach(): Promise<void> {
    await this.#rendererApi.initialize();
  }

  async onDetach(): Promise<void> {
    if (this.#xrSession) {
      await this.#xrSession.end();
      this.#xrSession = null;
    }
  }

  onUpdate(_frameData: XRFrame, _pose: XRViewerPose, _frame: number, _deltaTime: number, _avgFps: number, _onePercentLowFps: number): Promise<void> {
    return Promise.resolve();
  }

  onEvent(_event: Event): void {
  }

  setXRSession(session: XRSession) {
    this.#xrSession = session;
  }

  render(options: {
    xrGpuBinding: any;
    referenceSpace: XRReferenceSpace | XRBoundedReferenceSpace;
    projectionLayer: any;
    frameData: XRFrame;
    pose: XRViewerPose;
    frame: number;
    deltaTime: number;
    avgFps: number;
    onePercentLowFps: number;
  }) {
    const {
      xrGpuBinding,
      referenceSpace,
      projectionLayer,
      frameData,
      pose,
      frame,
      deltaTime,
      avgFps,
      onePercentLowFps,
    } = options;

    const commandEncoder = this.#beginFrame(frame);
    if (!commandEncoder) {
      return;
    }
    // Update the view and projection matrices for the current frame for each eye.
    this.#rendererApi.updateVRViewProjectionMatrices(pose);

    // Dispatch frame render event for the Left Eye (viewIndex 0).
    const leftEyeView = pose.views[0];
    const leftEyeSubImage = xrGpuBinding.getViewSubImage(projectionLayer, leftEyeView);
    const leftEyeViewDescriptor = leftEyeSubImage.getViewDescriptor();
    let { x, y, width, height } = leftEyeSubImage.viewport;
    this.#eventDispatcher.dispatch(new FrameRenderEvent(
      xrGpuBinding,
      referenceSpace,
      projectionLayer,
      frameData,
      pose,

      frame,
      deltaTime,
      avgFps,
      onePercentLowFps,

      x,
      y,
      width,
      height,
      this.#rendererApi.vrLeftEyeViewProjectionMatrixOffset,

      commandEncoder,
      leftEyeSubImage.colorTexture.createView(leftEyeViewDescriptor),
      leftEyeSubImage.depthStencilTexture.createView(leftEyeViewDescriptor),
    ));

    // Dispatch frame render event for the Right Eye (viewIndex 1).
    const rightEyeView = pose.views[1];
    const rightEyeSubImage = xrGpuBinding.getViewSubImage(projectionLayer, rightEyeView);
    const rightEyeViewDescriptor = rightEyeSubImage.getViewDescriptor();
    ({ x, y, width, height } = rightEyeSubImage.viewport);

    this.#eventDispatcher.dispatch(new FrameRenderEvent(
      xrGpuBinding,
      referenceSpace,
      projectionLayer,
      frameData,
      pose,

      frame,
      deltaTime,
      avgFps,
      onePercentLowFps,

      x,
      y,
      width,
      height,
      this.#rendererApi.vrRightEyeViewProjectionMatrixOffset,

      commandEncoder,
      rightEyeSubImage.colorTexture.createView(rightEyeViewDescriptor),
      rightEyeSubImage.depthStencilTexture.createView(rightEyeViewDescriptor),
    ));

    // end frame
    this.#endFrame(commandEncoder);
  }

  #beginFrame(frame: number) {
    const { gpuDevice } = this.#rendererApi;
    if (!gpuDevice) {
      return null;
    }

    const commandEncoder = gpuDevice.createCommandEncoder({
      label: `RenderLayer Frame Command Encoder (${frame})`,
    });
    return commandEncoder;
  }

  #endFrame(commandEncoder: GPUCommandEncoder) {
    // Submit all commands, collected by the encoder
    this.#rendererApi.gpuDevice.queue.submit([commandEncoder.finish()]);
  }
}

export default RenderLayer;
