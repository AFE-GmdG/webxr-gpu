import { delay, unknownToError } from "./utils";

import EventDispatcher from "./events/eventDispatcher";

import LayerStack from "./layers/layerStack";
import RenderLayer from "./layers/renderLayer";

import InitializeOptions from "../models/initializeOptions";
import XRState, { StateChangeCallback } from "../models/xrState";

import RendererApi from "../renderer/api";

/**
 * Abstract base class for XR applications.
 *
 * @remarks
 * Implementations should perform any setup required to prepare the app for use.
 * The `initialize` method now accepts a simple {@link InitializeOptions} object and
 * resolves with a {@link StateChangeCallback} used to update the application state
 * (`"loading"`, `"ready"`, `"running"`, `"error"`). This keeps integration simple and
 * avoids complex configuration objects for consumers of the library.
 *
 * For WebXR with WebGPU bindings to work, the following flags must be enabled in the chrome browser:
 * - [WebXR WebGPU Binding](chrome://flags/#webxr-webgpu-binding)
 * - [WebXR Projection Layers](chrome://flags/#webxr-projection-layers)
 *
 * Additionally, the following flags might be helpful for development and debugging:
 * - [WebXR Internals](chrome://flags/#webxr-internals)
 * - [WebXR Incubations](chrome://flags/#webxr-incubations)
 * - [OpenXR Spatial Entities](chrome://flags/#openxr-spatial-entities)
 *
 * @example
 * ```ts
 * async initialize(options: InitializeOptions): Promise<StateChangeCallback> {
 *   // Fordere den Button an, welchen der User klicken muss.
 *   const button = document.getElementById("start-stop-button");
 *
 *   // Füge einen Eventlistener hinzu, um auf Klicks des Buttons zu reagieren.
 *   // Je nach aktuellem Zustand der Anwendung (this.xrState) wird entweder options.onUserStart oder options.onUserStop aufgerufen.
 *   button.addEventListener("click", () => {
 *     const currentState = this.xrState;
 *     switch (currentState) {
 *       case "ready":
 *         options.onUserStart();
 *         break;
 *       case "running":
 *         options.onUserStop?.();
 *         break;
 *       default:
 *         throw new Error(`Start/Stop-Button clicked in invalid state: ${currentState}`);
 *     }
 *   });
 *
 *   // Definiere den Eventhandler, welcher auf Zustandsänderungen der Bibliothek reagiert.
 *   const onStateChange = (state: XRState) => {
 *     switch (state) {
 *       case "loading":
 *         button.textContent = "Loading...";
 *         button.disabled = true;
 *         break;
 *       case "ready":
 *         button.textContent = "Enter VR";
 *         button.disabled = false;
 *         break;
 *       case "running":
 *         button.textContent = "Stop VR";
 *         button.disabled = false;
 *         break;
 *       case "error":
 *         button.textContent = "Error occurred";
 *         button.disabled = true;
 *         break;
 *       default:
 *         assertNever(state);
 *     }
 *   };
 *
 *   // Setze den initialen Zustand des Start/Stop-Buttons.
 *   onStateChange(this.xrState);
 *
 *   // Gebe den Eventhandler an die Bibliothek weiter.
 *   return onStateChange;
 * }
 * ```
 */
abstract class Application {
  #xrState: XRState;
  #xrError: Error | null;

  get xrState() { return this.#xrState; }
  get xrError() { return this.#xrError; }

  #last100DeltaTimes: number[];
  #last100RenderTimes: number[];

  #layerStack: LayerStack;
  // #projectManager: ProjectManager;
  #rendererApi: RendererApi;
  #renderLayer: RenderLayer;

  #leftController: XRInputSource | null = null;
  #rightController: XRInputSource | null = null;

  #onStateChange: StateChangeCallback = () => { };

  get layerStack() { return this.#layerStack; }
  // get projectManager() { return this.#projectManager; }
  get eventDispatcher(): EventDispatcher { return this.#layerStack; }

  constructor() {
    this.#xrState = "loading";
    this.#xrError = null;

    this.#last100DeltaTimes = [];
    this.#last100RenderTimes = [];

    this.#layerStack = new LayerStack(this.#handleError.bind(this));
    // this.#projectManager = new ProjectManager();
    this.#rendererApi = new RendererApi();
    this.#renderLayer = new RenderLayer(
      this.eventDispatcher,
      this.#rendererApi,
    );
  }

  /**
   * The `initialize` method accepts a simple {@link InitializeOptions} object and must resolve
   * with a {@link StateChangeCallback} used to update the application state {@link XRState}
   * @param options Options to initialize the library.
   */
  abstract initialize(options: InitializeOptions): Promise<StateChangeCallback>;

  async run() {
    try {
      // Initialisierung der Renderer-API: Durch das hinzufügen des RenderLayers wird die
      // Renderer-API initialisiert (RendererLayer.onAttach)
      // Bevor this.initialize aufgerufen werden darf, muss zumindest der RenderLayer auf dem
      // LayerStack liegen, damit dieser garantiert die unterste Ebene darstellt.
      // Für die Initialisierung des RenderLayers ist die RendererAPI notwendig, weshalb diese
      // bei onAttach des RenderLayers initialisiert wird.
      await this.#layerStack.pushLayer(this.#renderLayer);

      // Bereite die Optionen für die initialize-Methode vor:
      const initializeOptions: InitializeOptions = {
        rendererApi: this.#rendererApi,
        onUserStart: this.#onUserStart.bind(this),
        onUserStop: this.#onUserStop.bind(this),
      };

      // Speichere den StateChangeCallback. Dieser wird unter anderem von onUserStart benötigt,
      // um Zustandsänderungen der Anwendung mitzuteilen (z.B. "ready" -> "running").
      const stateChangeCallback = await this.initialize(initializeOptions);
      this.#onStateChange = (state: XRState) => {
        this.#xrState = state;
        stateChangeCallback(state);
      };

      // Jetzt kann auch das XR Framework initialisiert werden, da die Anwendung bereit ist,
      // Fehler zu empfangen (onStateChange).
      const { xr } = navigator;

      if (!xr) {
        this.#handleError(new Error("WebXR not supported"));
        return;
      }

      if (!("XRGPUBinding" in window)) {
        this.#handleError(new Error("WebXR GPU Binding API not supported"));
        return;
      }

      if (!await xr.isSessionSupported("immersive-vr")) {
        this.#handleError(new Error("No connected VR headset found"));
        return;
      }

      this.#onStateChange("ready");

      // RequestAnimationFrame abwarten, damit die Anwendung korrekt im DOM gerendert wird.
      await delay(0);
    } catch (ex) {
      const error = unknownToError(ex);
      this.#handleError(error);
      return;
    }
  }

  shutdown() {
  }

  abstract handleError(error: Error): boolean;

  #handleError(error: Error) {
    this.#xrError = error;
    this.#onStateChange("error");
    this.handleError(error);
  }

  #onUserStart() {
    console.log("User requested to start XR session");

    this.#onStateChange("enterXR");
    const { xr } = navigator;
    xr!.requestSession(
      "immersive-vr",
      {
        requiredFeatures: [
          "webgpu",
          // "local", // Rotations- und Positionsabhängig, Ursprung bei den Augen
          "local-floor", // Rotations- und Positionsabhängig, Ursprung bei den Füssen
          // "bounded-floor", // Wie local-floor, zusätzlich können aber Raumgrenzen angefragt werden.
          // "unbounded", // Theoretisch für AR-Anwendungen im freien, also ohne Grenzen. API wird von vielen Geräten noch nicht unterstützt.
          // "viewer", // Ignoriert Kopfposition und Rotation, Ursprung bei den Augen. Geeignet für starre HUDs oder 3D-Video-Player.
        ],
        optionalFeatures: [],
      },
    ).then(async (session) => {
      console.log("XR Session started");

      session.addEventListener("end", (event: XRSessionEvent) => {
        console.log("XR Session ended by event", event);
        event.preventDefault();

        this.#onStateChange("ready");
      });

      // session.addEventListener("frameratechange", (event: Event) => {
      //   console.log("XR Session frameratechange event", event);
      // });

      session.addEventListener("inputsourceschange", (event: XRInputSourcesChangeEvent) => {
        console.log("XR Session inputsourceschange event", event);
      });

      // session.addEventListener("select", (event: XRInputSourceEvent) => {
      //   console.log("XR Session select event", event);
      // });

      // session.addEventListener("selectstart", (event: XRInputSourceEvent) => {
      //   console.log("XR Session selectstart event", event);
      // });

      // session.addEventListener("selectend", (event: XRInputSourceEvent) => {
      //   console.log("XR Session selectend event", event);
      // });

      // session.addEventListener("squeeze", (event: XRInputSourceEvent) => {
      //   console.log("XR Session squeeze event", event);
      // });

      // session.addEventListener("squeezestart", (event: XRInputSourceEvent) => {
      //   console.log("XR Session squeezestart event", event);
      // });

      // session.addEventListener("squeezeend", (event: XRInputSourceEvent) => {
      //   console.log("XR Session squeezeend event", event);
      // });

      // session.addEventListener("visibilitychange", (event: XRSessionEvent) => {
      //   console.log("XR Session visibilitychange event", event);
      // });

      // Sobald die Session gestartet ist, teilen wir dies dem RenderLayer mit.
      this.#renderLayer.setXRSession(session);

      // @ts-ignore - TypeScript kennt die XRGPUBinding API noch nicht. Auch gibt es noch keine Typedefinitions.
      // Sobald die Session gestartet ist, müssen wir die XRGPUBinding API verwenden, um eine Projection Layer zu erstellen
      // und diese der Session hinzuzufügen.
      // 1. Erstelle XRGPUBinding
      const xrGpuBinding = new XRGPUBinding(session, this.#rendererApi.gpuDevice);
      console.log("XRGPUBinding created", xrGpuBinding);

      // 2. Erstelle Projection Layer
      const projectionLayer = xrGpuBinding.createProjectionLayer({
        colorFormat: "bgra8unorm",
        depthStencilFormat: "depth32float",
      });

      // 3. Füge Projection Layer der Session hinzu
      session.updateRenderState({ layers: [projectionLayer] });

      // Frage den Reference Space an.
      // Dieser wird benötigt, um die View- und Projection-Matrizen für das Rendering zu berechnen.
      const referenceSpace = await session.requestReferenceSpace("local-floor");

      // Außerdem wechseln wir in den "running" Zustand, damit das Browser-UI entsprechend aktualisiert werden kann.
      this.#onStateChange("running");

      // Innerhalb des VR Headsets kann nun die Render-Loop starten.
      let lastFrameTime = 0;
      let last100DeltaTimesIndex = 0;
      let frame = 0;

      const onXRFrame = (time: number, frameData: XRFrame) => {
        // Berechne die vergangene Zeit seit dem letzten Frame. Für das erste Frame setzen wir einen Default-Wert von 16ms,
        // um Divisionen durch 0 zu vermeiden.
        const deltaTime = lastFrameTime === 0 ? 16 : time - lastFrameTime;
        lastFrameTime = time;

        if (this.#last100DeltaTimes.length < 100) {
          this.#last100DeltaTimes.push(deltaTime);
        } else {
          this.#last100DeltaTimes[last100DeltaTimesIndex++] = deltaTime;
          last100DeltaTimesIndex %= 100;
        }

        // Berechne durchschnittliche FPS und 1% Low FPS basierend auf den letzten 100 Frames.
        const totalDeltaTime = this.#last100DeltaTimes.reduce((a, b) => a + b, 0);
        const avgFps = this.#last100DeltaTimes.length * 1000 / totalDeltaTime;
        const onePercentLowFps = 1000 / Math.max(...this.#last100DeltaTimes);

        // Frage die aktuelle Pose der Session ab.
        const pose = frameData.getViewerPose(referenceSpace);

        // Frage die Input-Sources und Posen ab.
        // Die Input-Sources können leer sein und sich von Frame zu Frame ändern.
        this.#leftController = null;
        this.#rightController = null;
        for (const inputSource of session.inputSources) {
          if (inputSource.handedness === "left" && !this.#leftController) {
            this.#leftController = inputSource;
          }
          if (inputSource.handedness === "right" && !this.#rightController) {
            this.#rightController = inputSource;
          }
        }

        // Versuche im ersten Frame die maximale unterstützte Bildwiederholrate der Session zu setzen.
        if (frame === 0) {
          const supportedFrameRates = frameData.session.supportedFrameRates ? [...frameData.session.supportedFrameRates] : [];
          console.log(`Supported frame rates (${supportedFrameRates.length}): [${supportedFrameRates.join(", ")}]`);

          // Aktuell gibt die Meta Quest 2 keine supportedFrameRates zurück.
          // Technisch müsste sie aber 72Hz, 90Hz, 120Hz und 144Hz unterstützen.
          // Ich lasse den Code aber so, dass wenn supportedFrameRates verfügbar ist, die maximale unterstützte Bildwiederholrate <= 144Hz eingestellt wird.
          // Wenn supportedFrameRates nicht verfügbar ist, belassen wir es bei der Standard-Bildwiederholrate der Session (die normalerweise 72Hz beträgt).
          if (supportedFrameRates.length > 0) {
            const maxSupportedFrameRateLessOrEqualTo144 = Math.max(...supportedFrameRates.filter(fps => fps <= 144));
            // Fire and forget: Wir müssen nicht auf die Erfüllung der Promise warten, bevor wir mit dem Rendering fortfahren.
            frameData.session.updateTargetFrameRate(maxSupportedFrameRateLessOrEqualTo144);
          }
        }

        // Die Pose kann undefined sein, zum Beispiel wenn die Tracking-Daten verloren gegangen sind.
        // In diesem Fall einfach den Frame überspringen.
        if (!pose) {
          console.log(`XR Frame ${frame}: No viewer pose available, skipping frame`);

          ++frame;
          frameData.session.requestAnimationFrame(onXRFrame);
          return;
        }

        // console.log(`XR Frame ${frame}: deltaTime=${deltaTime.toFixed(2)}ms, avgFps=${avgFps.toFixed(2)}, 1%LowFps=${onePercentLowFps.toFixed(2)}`);

        // Update the view and projection matrices for the current frame for each eye.
        this.#rendererApi.updateVRViewProjectionMatrices(frameData, referenceSpace, pose, this.#leftController, this.#rightController);

        this.layerStack.onUpdate(frameData, pose, frame, deltaTime, avgFps, onePercentLowFps);
        this.#renderLayer.render({
          xrGpuBinding,
          referenceSpace,
          projectionLayer,
          frameData,
          pose,
          frame,
          deltaTime,
          avgFps,
          onePercentLowFps,
        });

        ++frame;
        frameData.session.requestAnimationFrame(onXRFrame);
      };

      session.requestAnimationFrame(onXRFrame);
    }, ex => {
      const error = unknownToError(ex);
      if (error instanceof DOMException) {
        // Wenn die Session nicht gestartet werden konnte,
        // z.B. weil der User die Berechtigung verweigert hat, gehen wir zurück in den "ready" Zustand,
        // damit der User es erneut versuchen kann.
        // Trotzdem geben wir den Fehler auf der Konsole aus, damit ich ihn bemerke.
        console.error(`Failed to start XR session:\n${error.message}`);
        this.#onStateChange("ready");
        return;
      }
      this.#handleError(error);
    });
  }

  #onUserStop() {
    const { xrSession } = this.#renderLayer;
    if (xrSession) {
      xrSession.end().then(() => {
        this.#onStateChange("ready");
      });
      return;
    }
    this.#onStateChange("ready");
  }
}

export default Application;
