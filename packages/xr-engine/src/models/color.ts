class Color {
  #color: Float32Array;
  get colorArray(): ReadonlyFloat32Array { return this.#color; }

  get redHDR() { return this.#color[0]; }
  set redHDR(value: number) { this.#color[0] = this.#clipToHDR(value); }

  get greenHDR() { return this.#color[1]; }
  set greenHDR(value: number) { this.#color[1] = this.#clipToHDR(value); }

  get blueHDR() { return this.#color[2]; }
  set blueHDR(value: number) { this.#color[2] = this.#clipToHDR(value); }

  get alphaUnorm() { return this.#color[3]; }
  set alphaUnorm(value: number) { this.#color[3] = this.#clipToUNorm(value); }

  get red() { return this.#convertToUInt8(this.#color[0]); }
  set red(value: number) { this.#color[0] = this.#clipToHDR(value / 255); }

  get green() { return this.#convertToUInt8(this.#color[1]); }
  set green(value: number) { this.#color[1] = this.#clipToHDR(value / 255); }

  get blue() { return this.#convertToUInt8(this.#color[2]); }
  set blue(value: number) { this.#color[2] = this.#clipToHDR(value / 255); }

  get alpha() { return this.#convertToUInt8(this.#color[3]); }
  set alpha(value: number) { this.#color[3] = this.#clipToUNorm(value / 255); }

  constructor() {
    this.#color = new Float32Array([0.0, 0.0, 0.0, 1.0]);
  }

  // Clone
  clone(): Color {
    const newColor = new Color();
    newColor.#color.set(this.#color);
    return newColor;
  }

  // Create Color from hex string (#RRGGBB or #RRGGBBAA)
  static fromHexString(hex: string): Color {
    const color = new Color();
    if (!/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) {
      return color;
    }

    color.red = parseInt(hex.slice(1, 3), 16);
    color.green = parseInt(hex.slice(3, 5), 16);
    color.blue = parseInt(hex.slice(5, 7), 16);
    color.alpha = hex.length === 9 ? parseInt(hex.slice(7, 9), 16) : 255;
    return color;
  }

  // Create Color from JSON
  static fromJSON(json: string): Color {
    try {
      const color = new Color();
      color.alphaUnorm = 1.0; // Default alpha to 1.0
      const obj = JSON.parse(json);
      if (typeof obj === "object"
        && obj != null
        && "r" in obj
        && typeof obj.r === "number"
        && "g" in obj
        && typeof obj.g === "number"
        && "b" in obj
        && typeof obj.b === "number"
      ) {
        color.redHDR = obj.r;
        color.greenHDR = obj.g;
        color.blueHDR = obj.b;
        if ("a" in obj && typeof obj.a === "number") {
          color.alphaUnorm = obj.a;
        }
      }
      return color;
    } catch {
      return new Color();
    }
  }

  // return clipped hex string in the format #RRGGBBAA
  toString() {
    const r = (this.#convertToUInt8(this.#color[0]) & 0xff).toString(16).padStart(2, "0");
    const g = (this.#convertToUInt8(this.#color[1]) & 0xff).toString(16).padStart(2, "0");
    const b = (this.#convertToUInt8(this.#color[2]) & 0xff).toString(16).padStart(2, "0");
    const a = (this.#convertToUInt8(this.#color[3]) & 0xff).toString(16).padStart(2, "0");
    return `#${r}${g}${b}${a}`;
  }

  // Serialize to JSON (full HDR values)
  toJSON() {
    return JSON.stringify({
      r: this.redHDR,
      g: this.greenHDR,
      b: this.blueHDR,
      a: this.alphaUnorm,
    });
  }

  // Equality check
  equals(other: Color): boolean {
    return this.#color[0] === other.#color[0]
      && this.#color[1] === other.#color[1]
      && this.#color[2] === other.#color[2]
      && this.#color[3] === other.#color[3];
  }

  // Similarity check with a tolerance
  isSimilar(other: Color, tolerance: number = 0.01): boolean {
    return Math.abs(this.#color[0] - other.#color[0]) <= tolerance
      && Math.abs(this.#color[1] - other.#color[1]) <= tolerance
      && Math.abs(this.#color[2] - other.#color[2]) <= tolerance
      && Math.abs(this.#color[3] - other.#color[3]) <= tolerance;
  }

  // Interprete this color as linear and return a sRGB version of it
  toSrgb(): Color {
    const srgbColor = new Color();
    const inv1_22 = 1 / 2.2;
    srgbColor.redHDR = Math.pow(this.#color[0], inv1_22);
    srgbColor.greenHDR = Math.pow(this.#color[1], inv1_22);
    srgbColor.blueHDR = Math.pow(this.#color[2], inv1_22);
    srgbColor.alphaUnorm = this.#color[3];
    return srgbColor;
  }

  // Interprete this color as sRGB and return a linear version of it
  toLinear(): Color {
    const linearColor = new Color();
    linearColor.redHDR = Math.pow(this.#color[0], 2.2);
    linearColor.greenHDR = Math.pow(this.#color[1], 2.2);
    linearColor.blueHDR = Math.pow(this.#color[2], 2.2);
    linearColor.alphaUnorm = this.#color[3];
    return linearColor;
  }

  // Clips a value to the range [0.0, 16.0] (HDR color range)
  // Typical unorm color values are in the range [0.0, 1.0],
  #clipToHDR(value: number): number {
    return Math.min(16.0, Math.max(0.0, value));
  }

  // Clips a value to the range [0.0, 1.0] (standard unorm color range)
  // Alpha values cannot exceed 1.0
  #clipToUNorm(value: number): number {
    return Math.min(1.0, Math.max(0.0, value));
  }

  // Converts a floating-point color component to an 8-bit unsigned integer (clipped)
  #convertToUInt8(value: number): number {
    return Math.round(this.#clipToUNorm(value) * 255);
  }
}

export default Color;
