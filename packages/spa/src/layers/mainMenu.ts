import Event from "@afegmdg/xr-engine/core/events/event";
import Layer from "@afegmdg/xr-engine/core/layers/layer";

import RendererApi from "@afegmdg/xr-engine/renderer/api";
import FrameRenderEvent from "@afegmdg/xr-engine/renderer/frameRenderEvent";

import floorGridShaderCode from "../shaders/floorGridShader.wgsl?raw";
import magicWandShaderCode from "../shaders/magicWand.wgsl?raw";

class MainMenuLayer extends Layer {
  static readonly floorGridModuleName = "MainMenu: Floor Grid Module";
  static readonly floorGridVertexBufferName = "MainMenu: Floor Grid Vertex Buffer";
  static readonly floorGridPipelineLayoutName = "MainMenu: Floor Grid Pipeline Layout";
  static readonly floorGridPipelineName = "MainMenu: Floor Grid Pipeline";

  static readonly magicWandModuleName = "Magic Wand Module";
  static readonly magicWandVertexBufferName = "Magic Wand Vertex Buffer";
  static readonly magicWandPipelineLayoutName = "Magic Wand Pipeline Layout";
  static readonly magicWandPipelineName = "Magic Wand Pipeline";

  #rendererApi: RendererApi;

  #floorGridVertexCount!: number;
  #floorGridVertexBuffer!: GPUBuffer;
  #floorGridPipeline!: GPURenderPipeline;

  #magicWandVertexCount!: number;
  #magicWandVertexBuffer!: GPUBuffer;
  #magicWandPipeline!: GPURenderPipeline;

  constructor(rendererApi: RendererApi) {
    super();
    this.#rendererApi = rendererApi;
  }

  async onAttach(): Promise<void> {
    const floorGridModule = await this.#rendererApi.getOrCreateNamedShaderModule(
      MainMenuLayer.floorGridModuleName,
      floorGridShaderCode,
    );

    const gridExtent = 1000;
    const gridSpacing = 10;
    const linesPerAxis = (gridExtent * 2 / gridSpacing) + 1;
    const linesCount = linesPerAxis * 2;
    this.#floorGridVertexCount = linesCount * 2;

    // Jeder Vertex hat eine Position (vec3) und eine Farbe (vec4).
    // Da der VertexBuffer auf 16 Byte ausgerichtet sein muss, wird für die Position
    // ein zusätzliches Padding-Float hinzugefügt, so dass jeder Vertex 32 Byte belegt.
    // (12 Byte Position, 4 Byte Padding, 16 Byte Farbe)
    const floatCount = this.#floorGridVertexCount * 8;
    const floorGridVertexData = new Float32Array(floatCount);

    // Erstelle die Vertex-Daten (CPU-seitig).
    let vertexOffset = 0;
    for (let i = -gridExtent; i <= gridExtent; i += gridSpacing) {
      let colorValue = 0.25; // Ein dunkleres Grau für die meisten Linien.
      if (i % (gridSpacing * 10) === 0) {
        colorValue = 0.5; // Ein helleres Grau für jede 10. Linie.
      }

      // Linie parallel zur Z-Achse
      floorGridVertexData[vertexOffset + 0x0] = i; // Linie erster Vertex, Position.x
      floorGridVertexData[vertexOffset + 0x1] = 0; // Linie erster Vertex, Position.y (immer 0)
      floorGridVertexData[vertexOffset + 0x2] = -gridExtent; // Linie erster Vertex, Position.z
      floorGridVertexData[vertexOffset + 0x3] = 0; // Linie erster Vertex, Padding
      floorGridVertexData[vertexOffset + 0x4] = (i === 0) ? 0.0 : colorValue; // Linie erster Vertex, Farbe.r
      floorGridVertexData[vertexOffset + 0x5] = (i === 0) ? 0.0 : colorValue; // Linie erster Vertex, Farbe.g
      floorGridVertexData[vertexOffset + 0x6] = (i === 0) ? 1.0 : colorValue; // Linie erster Vertex, Farbe.b (Linie auf der Z-Achse blau färben)
      floorGridVertexData[vertexOffset + 0x7] = 1.0; // Linie erster Vertex, Farbe.a

      floorGridVertexData[vertexOffset + 0x8] = i; // Linie zweiter Vertex, Position.x
      floorGridVertexData[vertexOffset + 0x9] = 0; // Linie zweiter Vertex, Position.y (immer 0)
      floorGridVertexData[vertexOffset + 0xa] = gridExtent; // Linie zweiter Vertex, Position.z
      floorGridVertexData[vertexOffset + 0xb] = 0; // Linie zweiter Vertex, Padding
      floorGridVertexData[vertexOffset + 0xc] = (i === 0) ? 0.0 : colorValue; // Linie zweiter Vertex, Farbe.r
      floorGridVertexData[vertexOffset + 0xd] = (i === 0) ? 0.0 : colorValue; // Linie zweiter Vertex, Farbe.g
      floorGridVertexData[vertexOffset + 0xe] = (i === 0) ? 1.0 : colorValue; // Linie zweiter Vertex, Farbe.b (Linie auf der Z-Achse blau färben)
      floorGridVertexData[vertexOffset + 0xf] = 1.0; // Linie zweiter Vertex, Farbe.a

      vertexOffset += 0x10;

      // Linie parallel zur X-Achse
      floorGridVertexData[vertexOffset + 0x0] = -gridExtent; // Linie erster Vertex, Position.x
      floorGridVertexData[vertexOffset + 0x1] = 0; // Linie erster Vertex, Position.y (immer 0)
      floorGridVertexData[vertexOffset + 0x2] = i; // Linie erster Vertex, Position.z
      floorGridVertexData[vertexOffset + 0x3] = 0; // Linie erster Vertex, Padding
      floorGridVertexData[vertexOffset + 0x4] = (i === 0) ? 1.0 : colorValue; // Linie erster Vertex, Farbe.r (Linie auf der X-Achse rot färben)
      floorGridVertexData[vertexOffset + 0x5] = (i === 0) ? 0.0 : colorValue; // Linie erster Vertex, Farbe.g
      floorGridVertexData[vertexOffset + 0x6] = (i === 0) ? 0.0 : colorValue; // Linie erster Vertex, Farbe.b
      floorGridVertexData[vertexOffset + 0x7] = 1.0; // Linie erster Vertex, Farbe.a

      floorGridVertexData[vertexOffset + 0x8] = gridExtent; // Linie zweiter Vertex, Position.x
      floorGridVertexData[vertexOffset + 0x9] = 0; // Linie zweiter Vertex, Position.y (immer 0)
      floorGridVertexData[vertexOffset + 0xa] = i; // Linie zweiter Vertex, Position.z
      floorGridVertexData[vertexOffset + 0xb] = 0; // Linie zweiter Vertex, Padding
      floorGridVertexData[vertexOffset + 0xc] = (i === 0) ? 1.0 : colorValue; // Linie zweiter Vertex, Farbe.r (Linie auf der X-Achse rot färben)
      floorGridVertexData[vertexOffset + 0xd] = (i === 0) ? 0.0 : colorValue; // Linie zweiter Vertex, Farbe.g
      floorGridVertexData[vertexOffset + 0xe] = (i === 0) ? 0.0 : colorValue; // Linie zweiter Vertex, Farbe.b
      floorGridVertexData[vertexOffset + 0xf] = 1.0; // Linie zweiter Vertex, Farbe.a

      vertexOffset += 0x10;
    }

    this.#floorGridVertexBuffer = this.#rendererApi.getOrCreateNamedBuffer(
      MainMenuLayer.floorGridVertexBufferName,
      {
        size: floorGridVertexData.byteLength,
        usage: GPUBufferUsage.VERTEX,
        mappedAtCreation: true,
      },
    );

    // Kopiere die Vertex-Daten in den GPU-Buffer.
    const mapping = new Float32Array(this.#floorGridVertexBuffer.getMappedRange());
    mapping.set(floorGridVertexData);
    this.#floorGridVertexBuffer.unmap();

    // Definiere den Vertex-Buffer-Layout für den Floor Grid Shader.
    const floorGridVertexBufferLayout: GPUVertexBufferLayout = {
      arrayStride: 32, // Jeder Vertex belegt 32 Byte (Position + Padding + Farbe)
      stepMode: "vertex",
      attributes: [{
        shaderLocation: 0, // Position im Shader
        offset: 0, // 0 Byte Offset für die Position
        format: "float32x3", // vec3 für die Position
      }, {
        shaderLocation: 1, // Farbe im Shader
        offset: 16, // 16 Byte Offset (nach Position + Padding)
        format: "float32x4", // vec4 für die Farbe
      }],
    };

    // Definiere das Pipeline-Layout für den Floor Grid Shader
    // Das VR Headset stellt die View und Projection Matizen über die RendererApi bereit.
    // Diese sind in der BindGroup mit dem Index 0 verfügbar, die automatisch von der RendererApi erstellt wird.
    const floorGridPipelineLayout = this.#rendererApi.getOrCreateNamedPipelineLayout(
      MainMenuLayer.floorGridPipelineLayoutName,
      {
        bindGroupLayouts: [
          this.#rendererApi.vrViewProjectionMatrixBindGroupLayout,
        ],
      },
    );

    // Erstelle die Render-Pipeline für den Floor Grid Shader.
    this.#floorGridPipeline = this.#rendererApi.getOrCreateNamedRenderPipeline(
      MainMenuLayer.floorGridPipelineName,
      {
        layout: floorGridPipelineLayout,
        vertex: {
          module: floorGridModule,
          entryPoint: "vs",
          buffers: [floorGridVertexBufferLayout],
        },
        fragment: {
          module: floorGridModule,
          entryPoint: "fs",
          targets: [{
            format: "bgra8unorm",
            blend: {
              color: {
                srcFactor: "one",
                dstFactor: "zero",
                operation: "add",
              },
              alpha: {
                srcFactor: "one",
                dstFactor: "zero",
                operation: "add",
              },
            },
          }],
        },
        primitive: {
          topology: "line-list",
          cullMode: "none",
        },
        depthStencil: {
          format: "depth32float",
          depthWriteEnabled: true,
          depthCompare: "less",
        },
        multisample: {
          count: 1,
        },
      },
    );

    // Erstelle das Shader-Modul für den Magic Wand Shader.
    // Dieser Shader wird später für die Darstellung der Zauberstäbe in der Hand benötigt.
    // Aktuell ist das 3D-Modell der Zauberstäbe noch ein einfaches Empty-Objekt (3D-Kreuz),
    // Da die Zauberstäbe vermutlich nicht nur im MainMenu benötigt werden, haben die Namenskonstanten
    // kein "MainMenu" Präfix. Vermutlich werden die Resourcen für die Zauberstäbe später in
    // einen eigenen Layer ausgelagert. Für den aktuellen Test reicht aber auch dieser Layer aus.
    const magicWandModule = await this.#rendererApi.getOrCreateNamedShaderModule(
      MainMenuLayer.magicWandModuleName,
      magicWandShaderCode,
    );

    // Das 3D-Modell der Zauberstäbe ist aktuell nur ein Empty-Objekt (3D-Kreuz), aber für beide Hände gleichzeitig.
    // Im Shader wird je nach VertexIndex unterschieden, ob die Rechte oder Linke Hand-Matrix verwendet werden muss.
    // (Auch das ist eine Sache, welche später geändert werden könnte...)
    this.#magicWandVertexCount = 12; // 3 Linien (X, Y, Z) * 2 Vertices pro Linie * 2 Hände
    const magicWandFloatCount = this.#magicWandVertexCount * 8; // 8 Floats pro Vertex (Position + Padding + Farbe)
    const magicWandVertexData = new Float32Array(magicWandFloatCount);

    for (let axis = 0; axis < 3; ++axis) {
      const x1 = (axis === 0) ? -0.1 : 0.0; // Startpunkt der Linie auf der X-Achse
      const y1 = (axis === 1) ? -0.1 : 0.0; // Startpunkt der Linie auf der Y-Achse
      const z1 = (axis === 2) ? -0.1 : 0.0; // Startpunkt der Linie auf der Z-Achse
      const x2 = (axis === 0) ? 0.1 : 0.0; // Endpunkt der Linie auf der X-Achse
      const y2 = (axis === 1) ? 0.1 : 0.0; // Endpunkt der Linie auf der Y-Achse
      const z2 = (axis === 2) ? 0.1 : 0.0; // Endpunkt der Linie auf der Z-Achse
      const r = (axis === 0) ? 1.0 : 0.0; // X-Achse rot
      const g = (axis === 1) ? 1.0 : 0.0; // Y-Achse grün
      const b = (axis === 2) ? 1.0 : 0.0; // Z-Achse blau
      const a = 1.0; // Alpha immer 1
      for (let hand = 0; hand < 2; ++hand) {
        const baseIndex = (axis * 2 + hand * 6) * 8; // 2 Vertices pro Linie, 8 Floats pro Vertex
        // Erster Vertex der Linie
        magicWandVertexData[baseIndex + 0x0] = x1;
        magicWandVertexData[baseIndex + 0x1] = y1;
        magicWandVertexData[baseIndex + 0x2] = z1;
        magicWandVertexData[baseIndex + 0x3] = 0; // Padding
        magicWandVertexData[baseIndex + 0x4] = r;
        magicWandVertexData[baseIndex + 0x5] = g;
        magicWandVertexData[baseIndex + 0x6] = b;
        magicWandVertexData[baseIndex + 0x7] = a;
        // Zweiter Vertex der Linie
        magicWandVertexData[baseIndex + 0x8] = x2;
        magicWandVertexData[baseIndex + 0x9] = y2;
        magicWandVertexData[baseIndex + 0xa] = z2;
        magicWandVertexData[baseIndex + 0xb] = 0; // Padding
        magicWandVertexData[baseIndex + 0xc] = r;
        magicWandVertexData[baseIndex + 0xd] = g;
        magicWandVertexData[baseIndex + 0xe] = b;
        magicWandVertexData[baseIndex + 0xf] = a;
      }
    }

    this.#magicWandVertexBuffer = this.#rendererApi.getOrCreateNamedBuffer(
      MainMenuLayer.magicWandVertexBufferName,
      {
        size: magicWandVertexData.byteLength,
        usage: GPUBufferUsage.VERTEX,
        mappedAtCreation: true,
      },
    );

    const magicWandMapping = new Float32Array(this.#magicWandVertexBuffer.getMappedRange());
    magicWandMapping.set(magicWandVertexData);
    this.#magicWandVertexBuffer.unmap();

    const magicWandVertexBufferLayout: GPUVertexBufferLayout = {
      arrayStride: 32, // Jeder Vertex belegt 32 Byte (Position + Padding + Farbe)
      stepMode: "vertex",
      attributes: [{
        shaderLocation: 0, // Position im Shader
        offset: 0, // 0 Byte Offset für die Position
        format: "float32x3", // vec3 für die Position
      }, {
        shaderLocation: 1, // Farbe im Shader
        offset: 16, // 16 Byte Offset (nach Position + Padding)
        format: "float32x4", // vec4 für die Farbe
      }],
    };

    const magicWandPipelineLayout = this.#rendererApi.getOrCreateNamedPipelineLayout(
      MainMenuLayer.magicWandPipelineLayoutName,
      {
        bindGroupLayouts: [
          this.#rendererApi.vrViewProjectionMatrixBindGroupLayout,
        ],
      },
    );

    this.#magicWandPipeline = this.#rendererApi.getOrCreateNamedRenderPipeline(
      MainMenuLayer.magicWandPipelineName,
      {
        layout: magicWandPipelineLayout,
        vertex: {
          module: magicWandModule,
          entryPoint: "vs",
          buffers: [magicWandVertexBufferLayout],
        },
        fragment: {
          module: magicWandModule,
          entryPoint: "fs",
          targets: [{
            format: "bgra8unorm",
            blend: {
              color: {
                srcFactor: "one",
                dstFactor: "zero",
                operation: "add",
              },
              alpha: {
                srcFactor: "one",
                dstFactor: "zero",
                operation: "add",
              },
            },
          }],
        },
        primitive: {
          topology: "line-list",
          cullMode: "none",
        },
        depthStencil: {
          format: "depth32float",
          depthWriteEnabled: true,
          depthCompare: "less",
        },
        multisample: {
          count: 1,
        },
      },
    );
  }

  async onDetach(): Promise<void> {
    throw new Error("Method not implemented.");
  }

  onUpdate(_frameData: XRFrame, _pose: XRViewerPose, _frame: number, _deltaTime: number, _avgFps: number, _onePercentLowFps: number): Promise<void> {
    return Promise.resolve();
  }

  onEvent(event: Event): void {
    if (event instanceof FrameRenderEvent) {
      this.#render(event);
    }
  }

  #render({
    // xrGpuBinding,
    // referenceSpace,
    // projectionLayer,
    // frameData,
    // pose,

    // frame,
    // deltaTime,
    // avgFps,
    // onePercentLowFps,

    x,
    y,
    width,
    height,
    vrViewProjectionMatrixOffset,

    commandEncoder,
    primaryColorTexture,
    primaryDepthTexture,
  }: FrameRenderEvent) {
    const mainMenuPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: primaryColorTexture,
        loadOp: "clear",
        storeOp: "store",
        clearValue: [0.1, 0.1, 0.1, 1], // rgba
      }],
      depthStencilAttachment: {
        view: primaryDepthTexture,
        depthLoadOp: "clear",
        depthStoreOp: "store",
        depthClearValue: 1,
      },
    });

    mainMenuPass.setViewport(x, y, width, height, 0, 1);
    mainMenuPass.setScissorRect(x, y, width, height);

    mainMenuPass.setPipeline(this.#floorGridPipeline);
    mainMenuPass.setVertexBuffer(0, this.#floorGridVertexBuffer);
    mainMenuPass.setBindGroup(0, this.#rendererApi.vrViewProjectionMatrixBindGroup, [vrViewProjectionMatrixOffset]);
    mainMenuPass.draw(this.#floorGridVertexCount, 1, 0, 0);

    mainMenuPass.setPipeline(this.#magicWandPipeline);
    mainMenuPass.setVertexBuffer(0, this.#magicWandVertexBuffer);
    // mainMenuPass.setBindGroup(0, this.#rendererApi.vrViewProjectionMatrixBindGroup, [vrViewProjectionMatrixOffset]);
    mainMenuPass.draw(this.#magicWandVertexCount, 1, 0, 0);

    mainMenuPass.end();
  }
}

export default MainMenuLayer;
