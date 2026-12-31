/** Writes numbers one after the other. */
export class ByteWriter {
  private readonly view: DataView<ArrayBuffer>;
  private at = 0;

  constructor(size: number) {
    this.view = new DataView(new ArrayBuffer(size));
  }

  u8(value: number): void {
    this.view.setUint8(this.at, value);
    this.at += 1;
  }
  i8(value: number): void {
    this.view.setInt8(this.at, value);
    this.at += 1;
  }
  u16(value: number): void {
    this.view.setUint16(this.at, value);
    this.at += 2;
  }
  u32(value: number): void {
    this.view.setUint32(this.at, value);
    this.at += 4;
  }
  f32(value: number): void {
    this.view.setFloat32(this.at, value);
    this.at += 4;
  }
  f64(value: number): void {
    this.view.setFloat64(this.at, value);
    this.at += 8;
  }
  /** Null travels as "not a number". */
  time(value: number | null): void {
    this.f64(value ?? NaN);
  }

  get bytes(): Uint8Array<ArrayBuffer> {
    return new Uint8Array(this.view.buffer, 0, this.at);
  }
}

/** Reads them back in the same order. Beyond the end it throws a RangeError. */
export class ByteReader {
  private readonly view: DataView;
  private at = 0;

  constructor(bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  u8(): number {
    return this.view.getUint8(this.at++);
  }
  i8(): number {
    return this.view.getInt8(this.at++);
  }
  u16(): number {
    this.at += 2;
    return this.view.getUint16(this.at - 2);
  }
  u32(): number {
    this.at += 4;
    return this.view.getUint32(this.at - 4);
  }
  f32(): number {
    this.at += 4;
    return this.view.getFloat32(this.at - 4);
  }
  f64(): number {
    this.at += 8;
    return this.view.getFloat64(this.at - 8);
  }
  time(): number | null {
    const value = this.f64();
    return Number.isNaN(value) ? null : value;
  }

  get isAtEnd(): boolean {
    return this.at === this.view.byteLength;
  }
}
