struct VertexInput {
  /* 0x00 - 0x0b */ @location(0) position: vec3<f32>,
  // Padding to 16 bytes for alignment
  /* 0x10 - 0x1f */ @location(1) color: vec4<f32>,
}

struct Uniforms {
  /* 0x00 - 0x3f */ view: mat4x4<f32>,
  /* 0x40 - 0x7f */ projection: mat4x4<f32>,
  /* 0x80 - 0xbf */ leftHand: mat4x4<f32>,
  /* 0xc0 - 0xff */ rightHand: mat4x4<f32>,
};

// Binding Group 0, Binding 0: Uniforms
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
};

// Vertex Shader
@vertex fn vs(
  input: VertexInput,
  @builtin(vertex_index) index: u32,
) -> VertexOutput {
  // Der vertex_index wird hier verwendet, um zwischen den Händen zu unterscheiden.
  // Aktuell soll ein Kreuz gezeichnet werden, bestehend aus je 3 Linien pro Hand:
  // - Linie 1: -0.1x bis +0.1x in Rot (x-Achse)
  // - Linie 2: -0.1y bis +0.1y in Grün (y-Achse)
  // - Linie 3: -0.1z bis +0.1z in Blau (z-Achse)
  // Die Vertices werden per Vertex-Buffer bereitgestellt und enthalten
  // die Positionen sowie die Farben für die Linien.
  // Die Positionen sind dabei in Modellkoordinaten definiert

  // Erste 6 Vertices für die linke Hand, nächste 6 für die rechte Hand
  let isLeftHand = (index / 6u) == 0u;

  // Die Positionen der Linien für das Kreuz sind in Modellkoordinaten definiert
  let modelPosition = vec4<f32>(input.position, 1.0);
  // Je nach Hand wird die entsprechende Transformationsmatrix angewendet
  var handMatrix = uniforms.rightHand;
  if (isLeftHand) {
    handMatrix = uniforms.leftHand;
  }
  // Zuerst wird die Handtransformation angewendet, um die Position in Weltkoordinaten zu bringen
  let worldPosition = handMatrix * modelPosition;
  // Anschließend wird die View-Transformation angewendet, um die Position in Kamerakoordinaten zu bringen
  let viewPosition = uniforms.view * worldPosition;
  // Schließlich muss noch die Projektion angewendet werden
  let projectedPosition = uniforms.projection * viewPosition;

  // Die Farbe bleibt unverändert, da sie bereits im VertexInput definiert ist
  // Erzeuge das VertexOutput mit der projizierten Position und der Farbe
  return VertexOutput(
    projectedPosition,
    input.color,
  );
}

// Fragment Shader
@fragment fn fs(input: VertexOutput) -> @location(0) vec4<f32> {
  // Die Farbe wird direkt aus dem VertexOutput übernommen
  return input.color;
}
