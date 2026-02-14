import { delay, humanReadableSize } from "../core/utils";

class RendererApi {
  /* static methods */
  static async validateShaderModule(module: GPUShaderModule) {
    const info = await module.getCompilationInfo();
    if (info.messages.length > 0) {
      let maxType: GPUCompilationMessageType = "info";
      const combinedMessages = info.messages.reduce<string[]>(
        (acc, cur) => {
          const { type, lineNum, linePos, message } = cur;
          if (type === "error") {
            maxType = "error";
          } else if (type === "warning" && maxType !== "error") {
            maxType = "warning";
          }
          acc.push(`- [${type}] ${lineNum}:${linePos} ${message}`);
          return acc;
        },
        [],
      );
      const label = module.label ?? "Shader Module";
      console[maxType](`${label} Compilation Info:\n${combinedMessages.join("\n")}`);
      if ((maxType as GPUCompilationMessageType) === "error") {
        throw new Error(`${label} compilation failed:\n${combinedMessages.join("\n")}`);
      }
    }
  }

  #gpuDevice!: GPUDevice;

  #vrViewProjectionMatrixUniformBufferData!: Float32Array;
  #vrViewProjectionMatrixUniformBuffer!: GPUBuffer;
  #vrViewProjectionMatrixBindGroupLayout!: GPUBindGroupLayout;
  #vrViewProjectionMatrixBindGroup!: GPUBindGroup;
  #vrLeftEyeViewProjectionMatrixOffset = 0; // Das linke Auge belegt die ersten 256 Byte im Uniform Buffer.
  #vrRightEyeViewProjectionMatrixOffset = 256; // Das rechte Auge belegt die zweiten 256 Byte im Uniform Buffer.

  #nearestSampler!: GPUSampler;
  #linearSampler!: GPUSampler;

  #namedShaderModules = new Map<string, GPUShaderModule>();
  #namedTextures = new Map<string, GPUTexture>();
  #namedBuffers = new Map<string, GPUBuffer>();
  #namedBindGroupLayouts = new Map<string, GPUBindGroupLayout>();
  #namedBindGroups = new Map<string, GPUBindGroup>();
  #namedPipelineLayouts = new Map<string, GPUPipelineLayout>();
  #namedRenderPipelines = new Map<string, GPURenderPipeline>();

  get gpuDevice() { return this.#gpuDevice; }

  get vrViewProjectionMatrixUniformBuffer() { return this.#vrViewProjectionMatrixUniformBuffer; }
  get vrViewProjectionMatrixBindGroupLayout() { return this.#vrViewProjectionMatrixBindGroupLayout; }
  get vrViewProjectionMatrixBindGroup() { return this.#vrViewProjectionMatrixBindGroup; }
  get vrLeftEyeViewProjectionMatrixOffset() { return this.#vrLeftEyeViewProjectionMatrixOffset; }
  get vrRightEyeViewProjectionMatrixOffset() { return this.#vrRightEyeViewProjectionMatrixOffset; }

  get nearestSampler() { return this.#nearestSampler; }
  get linearSampler() { return this.#linearSampler; }

  async initialize(): Promise<void> {
    this.#gpuDevice = await this.#initializeGpuDevice();

    // Erstelle den CPU-Seitigen Buffer für die VR ViewProjection Matrizen.
    this.#vrViewProjectionMatrixUniformBufferData = new Float32Array(128); // 16 floats pro Matrix, 4 Matrizen pro Auge, 2 Augen -> 16 * 4 * 2 = 128 floats

    // Initialisiere den VR ViewProjection Matrix Uniform Buffer und das zugehörige Bind Group.
    // Der VR ViewProjection Matrix Uniform Buffer speichert die View und Projection Matrizen für beide Augen.
    // Jede Matrix ist 16 floats groß, also 64 Byte.
    // Je Auge existiert eine View und eine Projection Matrix, aber da statische Offsets in den Buffer
    // auf 256 Byte ausgerichtet sein müssen, reserviere ich für jedes Auge 256 Bytes.
    // In Zukunft könnten hier also noch 2 weitere Matrizen pro Auge Platz finden.
    this.#vrViewProjectionMatrixUniformBuffer = this.#gpuDevice.createBuffer({
      label: "VR ViewProjection Matrix Uniform Buffer",
      size: 512, // 2 Augen * 256 Byte pro Auge
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      mappedAtCreation: false,
    });
    // Das Bind Group Layout für die VR ViewProjection Matrix enthält nur den Uniform Buffer mit den View und Projection Matrizen.
    // Da die Bind Group für beide Augen verwendet wird, nutzt die Bind Group einen dynamischen Uniform Buffer Offset,
    // um die Daten für das jeweils aktuelle Auge zu adressieren.
    // Damit die Bind Group sowohl im Vertex als auch im Fragment Shader verwendet werden kann,
    // wird die Sichtbarkeit auf GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT gesetzt.
    this.#vrViewProjectionMatrixBindGroupLayout = this.#gpuDevice.createBindGroupLayout({
      label: "VR ViewProjection Matrix Bind Group Layout",
      entries: [{
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: {
          type: "uniform",
          hasDynamicOffset: true,
          minBindingSize: 256, // Ein Auge belegt 256 Byte im Uniform Buffer, auch wenn vorerst nur 128 Byte je Auge verwendet werden.
        },
      }],
    });
    // Die Bind Group für die VR ViewProjection Matrix bindet den Uniform Buffer an Binding 0.
    // Dies muss im jeweiligen Shader berücksichtigt werden.
    this.#vrViewProjectionMatrixBindGroup = this.#gpuDevice.createBindGroup({
      label: "VR ViewProjection Matrix Bind Group",
      layout: this.#vrViewProjectionMatrixBindGroupLayout,
      entries: [{
        binding: 0,
        resource: {
          buffer: this.#vrViewProjectionMatrixUniformBuffer,
          offset: 0,
          size: 256, // Ein Auge belegt 256 Byte im Uniform Buffer, auch wenn vorerst nur 128 Byte je Auge verwendet werden.
        },
      }],
    });

    // Initialisiere die beiden Sampler, die in der Anwendung verwendet werden.
    // Der Nearest Sampler wird für die Darstellung von Pixel Art verwendet,
    // während der Linear Sampler für die Darstellung von hochauflösenden Texturen verwendet wird.
    this.#nearestSampler = this.#gpuDevice.createSampler({
      label: "Nearest Sampler",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
      addressModeW: "clamp-to-edge",
      magFilter: "nearest",
      minFilter: "nearest",
      mipmapFilter: "nearest",
      maxAnisotropy: 1,
    });
    this.#linearSampler = this.#gpuDevice.createSampler({
      label: "Linear Sampler",
      addressModeU: "repeat",
      addressModeV: "repeat",
      addressModeW: "repeat",
      magFilter: "linear",
      minFilter: "linear",
      mipmapFilter: "linear",
      maxAnisotropy: 4,
    });
  }

  async #initializeGpuDevice() {
    const { gpu } = navigator;
    if (!gpu) {
      throw new Error("WebGPU is not supported on this browser.");
    }

    // Allow the browser to render the initial UI. Requesting an adapter
    // can take some time and might block the browser rendering.
    // It's nice to see something on screen while waiting.
    await delay(100);

    const adapter = await gpu.requestAdapter({
      // Currently the application runs file with
      // the "compatibility" feature level.
      // However, I might want to use "core" only features
      // in the future. Therefore, I request "core" from the beginning.
      featureLevel: "core", //"compatibility",

      // The powerPreference option is currently ignored when calling requestAdapter() on Windows.
      // See https://crbug.com/369219127
      // powerPreference: "high-performance",

      // Even if forceFallbackAdapter is false, the returned adapter might still be a fallback adapter.
      // A fallback adapter typically is a software implementation and therefore really slow.
      // However, a software implementation might be the reference implementation of W3C and therefore fully support all features.
      // As of now, this is not the case - currently, there is no fallback adapter implementation on Google Chrome.
      // (And I think there isn't any on other browsers as well.)
      // This option might become deprecated before even a single browser support `true` for this option.
      forceFallbackAdapter: false,

      // I've done the first successful tests with WebXR and WebGPU bindings.
      // For now, this works only on Chrome Windows and requires additional floags to be enabled in the browser:
      // - chrome://flags/#webxr-projection-layers
      // - chrome://flags/#webxr-webgpu-binding
      // - chrome://flags/#webxr-internals
      // You must connect the Meta Quest device (USB or Air Link), render the Page on the Desktop and start the XR session
      // from within the Headset using the Remote Desktop View.
      // I will add some features to use WebXR with WebGPU in this engine. The flag set to true has no negative impact - so I keep it enabled.
      xrCompatible: true,
    });

    if (!adapter) {
      throw new Error("No suitable GPU adapter found");
    }

    if (adapter.info.isFallbackAdapter) {
      // TODO: Handle fallback adapters more gracefully.
      // Maybe add a parameter to allow the application to run on a fallback adapter.
      // For now, just throw an error.
      throw new Error("The GPU adapter is a fallback adapter. WebGPU might not be fully supported on this device.");
    }

    // I request some moderately high limits to be able to run the engine on a wide range of devices.
    // 256 MB for Buffers and Storage Buffers should be sufficient for most applications.
    // The Texture Array Layer Limit of 1024 is more than the W3C minimum of 256 - but I need some big arrays for the Descent Level Renderer.
    // Most of the other limits are set to the W3C minimum - I don't need higher values.
    // As for the required features: I'll use float32 blending and filtering. I didn't even know why this was an optional feature.
    // The texture-compression-bc is a feature I want to use in the future to reduce the memory footprint of textures.
    // The indirect-first-instance was added after I did some instanced rendering tests - it's currently not used.
    // Same goes for bgra8unorm-storage - I might use it in the future again.
    const device = await adapter.requestDevice({
      label: "GPU Device",
      requiredFeatures: [
        "float32-blendable",
        "float32-filterable",
        "texture-compression-bc",
        "indirect-first-instance",
        "bgra8unorm-storage",
      ],
      requiredLimits: {
        maxBufferSize: 268435456,
        maxStorageBufferBindingSize: 268435456,
        maxColorAttachments: 4,
        maxColorAttachmentBytesPerSample: 128,
        maxTextureDimension1D: 1024,
        maxTextureDimension2D: 4096,
        maxTextureDimension3D: 256,
        maxTextureArrayLayers: 1024,
        maxVertexBuffers: 4,
        minStorageBufferOffsetAlignment: 256,
        minUniformBufferOffsetAlignment: 256,
        maxInterStageShaderVariables: 16,
        maxSampledTexturesPerShaderStage: 8,
        maxSamplersPerShaderStage: 8,
        maxStorageBuffersPerShaderStage: 8,
        maxStorageTexturesPerShaderStage: 4,
        maxUniformBuffersPerShaderStage: 4,
      },
      defaultQueue: {
        label: "Default GPU Queue",
      },
    });

    // Log some nice information about the adapter and device to the console.
    const { info: { architecture, vendor } } = adapter;
    const { features, limits: { maxBufferSize, maxStorageBufferBindingSize, maxTextureDimension2D } } = device;
    const limits = [
      `maxBufferSize: ${humanReadableSize(maxBufferSize)}`,
      `maxStorageBufferBindingSize: ${humanReadableSize(maxStorageBufferBindingSize)}`,
      `maxTextureDimension2D: ${maxTextureDimension2D}`,
    ];

    console.log(`Adapter Info: ${vendor} ${architecture}`);
    console.log(`Features:\n- ${[...features].join("\n- ")}`);
    console.log(`Limits:\n- ${limits.join("\n- ")}`);

    return device;
  }

  /* VR View und Projection-, sowie Controller Matrizen */
  updateVRViewProjectionMatrices(
    frameData: XRFrame,
    referenceSpace: XRReferenceSpace | XRBoundedReferenceSpace,
    pose: XRViewerPose,
    leftController: XRInputSource | null,
    rightController: XRInputSource | null,
  ) {
    // Aktualisiere die View und Projection Matrizen für beide Augen im CPU-seitigen Buffer.
    const leftEyeView = pose.views[0];
    const rightEyeView = pose.views[1];
    this.#vrViewProjectionMatrixUniformBufferData.set(leftEyeView.transform.inverse.matrix, 0); // Linkes Auge, View Matrix
    this.#vrViewProjectionMatrixUniformBufferData.set(leftEyeView.projectionMatrix, 16); // Linkes Auge, Projection Matrix
    this.#vrViewProjectionMatrixUniformBufferData.set(rightEyeView.transform.inverse.matrix, 64); // Rechtes Auge, View Matrix
    this.#vrViewProjectionMatrixUniformBufferData.set(rightEyeView.projectionMatrix, 80); // Rechtes Auge, Projection Matrix

    // Setze den float @32, @48, @96 und @112 auf -100.
    // Den Wert kann ich im Shader abfragen, um zu erkennen, ob die Controller Posen gültig sind.
    // Ein Wert von -100 für M[00] in der Transform-Matrix ist so gut wie ausgeschlossen.
    // Der Matrix-Wert M[00] wird für die Skalierung der Controller verwendet.
    // Übliche Werte wären hier in etwa im Bereich von 0.0 bis 1.0.
    // Ein Wert von -100 ergibt hier keinen Sinn und ist als Indikator für "Controller nicht vorhanden" gut geeignet.
    // Bei vorhandenen Controllern werden die Werte an diesen Offsets mit den tatsächlichen Transformationsdaten der Controller überschrieben.
    this.#vrViewProjectionMatrixUniformBufferData[32] = -100; // Linkes Auge, Controller Pose (linke Hand)
    this.#vrViewProjectionMatrixUniformBufferData[48] = -100; // Linkes Auge, Controller Pose (rechte Hand)
    this.#vrViewProjectionMatrixUniformBufferData[96] = -100; // Rechtes Auge, Controller Pose (linke Hand)
    this.#vrViewProjectionMatrixUniformBufferData[112] = -100; // Rechtes Auge, Controller Pose (rechte Hand)

    if (leftController && leftController.gripSpace) {
      const leftPose = frameData.getPose(leftController.gripSpace, referenceSpace);
      if (leftPose) {
        // Ob ich hier die transform.matrix oder die inverse.matrix verwenden muss,
        // muss ich noch ermitteln.
        // Aktuell gebe ich erst einmal die transform.matrix aus...

        // linke Hand Position und Rotation @ 32 (Matrix für linkes Auge)
        this.#vrViewProjectionMatrixUniformBufferData.set(leftPose.transform.matrix, 32);
        // linke Hand Position und Rotation @ 96 (Matrix für rechtes Auge)
        this.#vrViewProjectionMatrixUniformBufferData.set(leftPose.transform.matrix, 96);
      }
    }

    if (rightController && rightController.gripSpace) {
      const rightPose = frameData.getPose(rightController.gripSpace, referenceSpace);
      if (rightPose) {
        // rechte Hand Position und Rotation @ 48 (Matrix für linkes Auge)
        this.#vrViewProjectionMatrixUniformBufferData.set(rightPose.transform.matrix, 48);
        // rechte Hand Position und Rotation @ 112 (Matrix für rechtes Auge)
        this.#vrViewProjectionMatrixUniformBufferData.set(rightPose.transform.matrix, 112);
      }
    }

    this.#gpuDevice.queue.writeBuffer(
      this.#vrViewProjectionMatrixUniformBuffer,
      0,
      this.#vrViewProjectionMatrixUniformBufferData.buffer,
    );
  }

  /* named resources */

  // named ShaderModules
  async getOrCreateNamedShaderModule(label: string, code: string): Promise<GPUShaderModule> {
    let module = this.#namedShaderModules.get(label);
    if (!module) {
      module = this.#gpuDevice.createShaderModule({
        label,
        code,
      });
      await RendererApi.validateShaderModule(module);
      this.#namedShaderModules.set(label, module);
    }
    return module;
  }

  destroyNamedShaderModule(label: string): void {
    const module = this.#namedShaderModules.get(label);
    if (module) {
      // GPUShaderModule does not have a destroy() method
      this.#namedShaderModules.delete(label);
    }
  }

  // named Textures
  getNamedTexture(label: string): GPUTexture | undefined {
    return this.#namedTextures.get(label);
  }

  createNamedTexture(label: string, descriptor: GPUTextureDescriptor): GPUTexture {
    if (this.#namedTextures.has(label)) {
      this.#namedTextures.get(label)!.destroy();
    }
    const texture = this.#gpuDevice.createTexture({
      ...descriptor,
      label,
    });
    this.#namedTextures.set(label, texture);
    return texture;
  }

  getOrCreateNamedTexture(label: string, descriptor: GPUTextureDescriptor): GPUTexture {
    let texture = this.#namedTextures.get(label);
    if (!texture) {
      texture = this.#gpuDevice.createTexture({
        ...descriptor,
        label,
      });
      this.#namedTextures.set(label, texture);
    }
    return texture;
  }

  destroyNamedTexture(label: string): void {
    const texture = this.#namedTextures.get(label);
    if (texture) {
      texture.destroy();
      this.#namedTextures.delete(label);
    }
  }

  // named GPUBuffers
  getNamedBuffer(label: string): GPUBuffer | undefined {
    return this.#namedBuffers.get(label);
  }

  createNamedBuffer(label: string, descriptor: GPUBufferDescriptor): GPUBuffer {
    if (this.#namedBuffers.has(label)) {
      this.#namedBuffers.get(label)!.destroy();
    }
    const buffer = this.#gpuDevice.createBuffer({
      ...descriptor,
      label,
    });
    this.#namedBuffers.set(label, buffer);
    return buffer;
  }

  getOrCreateNamedBuffer(label: string, descriptor: GPUBufferDescriptor): GPUBuffer {
    let buffer = this.#namedBuffers.get(label);
    if (!buffer) {
      buffer = this.#gpuDevice.createBuffer({
        ...descriptor,
        label,
      });
      this.#namedBuffers.set(label, buffer);
    }
    return buffer;
  }

  destroyNamedBuffer(label: string): void {
    const buffer = this.#namedBuffers.get(label);
    if (buffer) {
      buffer.destroy();
      this.#namedBuffers.delete(label);
    }
  }

  // named GPUBindGroupLayouts
  getNamedBindGroupLayout(label: string): GPUBindGroupLayout | undefined {
    return this.#namedBindGroupLayouts.get(label);
  }

  createNamedBindGroupLayout(label: string, descriptor: GPUBindGroupLayoutDescriptor): GPUBindGroupLayout {
    if (this.#namedBindGroupLayouts.has(label)) {
      this.#namedBindGroupLayouts.delete(label);
    }
    const layout = this.#gpuDevice.createBindGroupLayout({
      ...descriptor,
      label,
    });
    this.#namedBindGroupLayouts.set(label, layout);
    return layout;
  }

  getOrCreateNamedBindGroupLayout(label: string, descriptor: GPUBindGroupLayoutDescriptor): GPUBindGroupLayout {
    let layout = this.#namedBindGroupLayouts.get(label);
    if (!layout) {
      layout = this.#gpuDevice.createBindGroupLayout({
        ...descriptor,
        label,
      });
      this.#namedBindGroupLayouts.set(label, layout);
    }
    return layout;
  }

  destroyNamedBindGroupLayout(label: string): void {
    const layout = this.#namedBindGroupLayouts.get(label);
    if (layout) {
      // GPUBindGroupLayout does not have a destroy() method
      this.#namedBindGroupLayouts.delete(label);
    }
  }

  // named GPUBindGroups
  getNamedBindGroup(label: string): GPUBindGroup | undefined {
    return this.#namedBindGroups.get(label);
  }

  createNamedBindGroup(label: string, descriptor: GPUBindGroupDescriptor): GPUBindGroup {
    if (this.#namedBindGroups.has(label)) {
      this.#namedBindGroups.delete(label);
    }
    const bindGroup = this.#gpuDevice.createBindGroup({
      ...descriptor,
      label,
    });
    this.#namedBindGroups.set(label, bindGroup);
    return bindGroup;
  }

  getOrCreateNamedBindGroup(label: string, descriptor: GPUBindGroupDescriptor): GPUBindGroup {
    let bindGroup = this.#namedBindGroups.get(label);
    if (!bindGroup) {
      bindGroup = this.#gpuDevice.createBindGroup({
        ...descriptor,
        label,
      });
      this.#namedBindGroups.set(label, bindGroup);
    }
    return bindGroup;
  }

  destroyNamedBindGroup(label: string): void {
    const bindGroup = this.#namedBindGroups.get(label);
    if (bindGroup) {
      // GPUBindGroup does not have a destroy() method
      this.#namedBindGroups.delete(label);
    }
  }

  // named GPUPipelineLayouts
  getNamedPipelineLayout(label: string): GPUPipelineLayout | undefined {
    return this.#namedPipelineLayouts.get(label);
  }

  createNamedPipelineLayout(label: string, descriptor: GPUPipelineLayoutDescriptor): GPUPipelineLayout {
    if (this.#namedPipelineLayouts.has(label)) {
      this.#namedPipelineLayouts.delete(label);
    }
    const pipelineLayout = this.#gpuDevice.createPipelineLayout({
      ...descriptor,
      label,
    });
    this.#namedPipelineLayouts.set(label, pipelineLayout);
    return pipelineLayout;
  }

  getOrCreateNamedPipelineLayout(label: string, descriptor: GPUPipelineLayoutDescriptor): GPUPipelineLayout {
    let pipelineLayout = this.#namedPipelineLayouts.get(label);
    if (!pipelineLayout) {
      pipelineLayout = this.#gpuDevice.createPipelineLayout({
        ...descriptor,
        label,
      });
      this.#namedPipelineLayouts.set(label, pipelineLayout);
    }
    return pipelineLayout;
  }

  destroyNamedPipelineLayout(label: string): void {
    const pipelineLayout = this.#namedPipelineLayouts.get(label);
    if (pipelineLayout) {
      // GPUPipelineLayout does not have a destroy() method
      this.#namedPipelineLayouts.delete(label);
    }
  }

  // named GPURenderPipelines
  getNamedRenderPipeline(label: string): GPURenderPipeline | undefined {
    return this.#namedRenderPipelines.get(label);
  }

  createNamedRenderPipeline(label: string, descriptor: GPURenderPipelineDescriptor): GPURenderPipeline {
    if (this.#namedRenderPipelines.has(label)) {
      this.#namedRenderPipelines.delete(label);
    }
    const renderPipeline = this.#gpuDevice.createRenderPipeline({
      ...descriptor,
      label,
    });
    this.#namedRenderPipelines.set(label, renderPipeline);
    return renderPipeline;
  }

  getOrCreateNamedRenderPipeline(label: string, descriptor: GPURenderPipelineDescriptor): GPURenderPipeline {
    let renderPipeline = this.#namedRenderPipelines.get(label);
    if (!renderPipeline) {
      renderPipeline = this.#gpuDevice.createRenderPipeline({
        ...descriptor,
        label,
      });
      this.#namedRenderPipelines.set(label, renderPipeline);
    }
    return renderPipeline;
  }

  destroyNamedRenderPipeline(label: string): void {
    const renderPipeline = this.#namedRenderPipelines.get(label);
    if (renderPipeline) {
      // GPURenderPipeline does not have a destroy() method
      this.#namedRenderPipelines.delete(label);
    }
  }
}

export default RendererApi;
