// Texture Sampler: Nearest Neighbour, Clamp to Edge
@group(0) @binding(0) var colorAttachmentSampler: sampler;
// Texture: colorAttachment von der CubePipeline
@group(0) @binding(1) var colorAttachment: texture_2d<f32>;

struct VertexOutput {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex fn vs(
  @builtin(vertex_index) index: u32,
) -> VertexOutput {
  let pos_uv = array<vec4<f32>, 3>(
    vec4<f32>(-1.0, -1.0, 0.0, 1.0),
    vec4<f32>(3.0, -1.0, 2.0, 1.0),
    vec4<f32>(-1.0, 3.0, 0.0, -1.0),
  );

  var output: VertexOutput;
  output.pos = vec4<f32>(pos_uv[index].xy, 0.0, 1.0);
  output.uv = pos_uv[index].zw;
  return output;
}

@fragment fn fs(input: VertexOutput) -> @location(0) vec4<f32> {
  let color: vec4<f32> = textureSample(colorAttachment, colorAttachmentSampler, input.uv);
  return vec4<f32>(color.rgb, 1.0);
}
