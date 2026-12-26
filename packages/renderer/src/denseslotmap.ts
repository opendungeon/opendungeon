import { error, ok, type Result } from "@opendungeon/result";

export class DenseSlotMap {
  private readonly buffer: ArrayBuffer;
  private readonly elementByteSize: number;
  private reuseSlots: number[];
  private slots: (number | null)[];
  private _count: number;

  readonly capacity: number;

  constructor(elementByteSize: number, capacity: number) {
    this.buffer = new ArrayBuffer(elementByteSize * capacity);
    this.elementByteSize = elementByteSize;
    this.reuseSlots = [];
    this.slots = [];
    this._count = 0;
    this.capacity = capacity;
  }

  get bytes(): Uint8Array<ArrayBuffer> {
    return new Uint8Array(this.buffer, 0, this.elementByteSize * this._count);
  }

  get count(): number {
    return this._count;
  }

  create(buffer: Uint8Array<ArrayBuffer>): Result<number, string> {
    if (this._count >= this.capacity) {
      return error("Map is at capacity.");
    }

    if (buffer.byteLength !== this.elementByteSize) {
      return error(
        `Invalid buffer size. Expected ${this.elementByteSize} and received ${buffer.byteLength}`,
      );
    }

    const index = this._count;
    this._count++;

    const offset = index * this.elementByteSize;
    const length = this.elementByteSize;
    new Uint8Array(this.buffer, offset, length).set(buffer);

    const slotIndex =
      this.reuseSlots.length >= 1
        ? this.reuseSlots.pop()!
        : (() => {
            const slot = this.slots.length;
            this.slots.push(null);
            return slot;
          })();

    this.slots[slotIndex] = index;
    return ok(slotIndex);
  }

  get(slotIndex: number): Result<Uint8Array<ArrayBuffer>, string> {
    const index = this.slots[slotIndex];
    if (index === null || index === undefined) {
      return error("Invalid slot.");
    }

    const offset = index * this.elementByteSize;
    const length = this.elementByteSize;
    return ok(new Uint8Array(this.buffer, offset, length));
  }

  delete(slot: number): Result<void, string> {
    const index = this.slots[slot];
    if (index === null || index === undefined) {
      return error("Invalid slot.");
    }

    const isTail = index === this._count - 1;
    if (isTail) {
      this.slots[slot] = null;
      this.reuseSlots.push(slot);
      this._count--;
      return ok(undefined);
    }

    const lastIndexSlot = this.slots.findIndex((index) => index === this._count - 1);
    if (lastIndexSlot < 0) {
      return error("Last element has no valid slot.");
    }

    const lastElementOffset = this.elementByteSize * (this._count - 1);
    const view = new Uint8Array(this.buffer, 0, this.elementByteSize * this._count);
    const offset = index * this.elementByteSize;
    view.copyWithin(offset, lastElementOffset);

    this.slots[lastIndexSlot] = index;
    this.slots[slot] = null;
    this.reuseSlots.push(slot);
    this._count--;

    return ok(undefined);
  }

  clear() {
    this._count = 0;
    this.slots = [];
    this.reuseSlots = [];
  }
}
