import { error, ok, type Result } from "@opendungeon/result";

type Slot<T> = { element: T; slotIndex: number };
export type ElementConstructor<T> = new (buffer: ArrayBuffer, byteOffset?: number) => T;

export class DenseSlotMap<T> {
  private buffer: ArrayBuffer;
  private elementByteSize: number;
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

  create(constructor: ElementConstructor<T>): Result<Slot<T>, string> {
    if (this._count >= this.capacity) {
      return error("Map is at capacity.");
    }

    const index = this._count;
    this._count++;

    const offset = index * this.elementByteSize;
    const element = new constructor(this.buffer, offset);

    const slotIndex =
      this.reuseSlots.length >= 1
        ? this.reuseSlots.shift()!
        : (() => {
            const slot = this.slots.length;
            this.slots.push(null);
            return slot;
          })();

    this.slots[slotIndex] = index;
    return ok({ element, slotIndex });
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

  get(constructor: ElementConstructor<T>, slotIndex: number): Result<T, string> {
    const index = this.slots[slotIndex];
    if (index === null || index === undefined) {
      return error("Invalid slot.");
    }

    const offset = index * this.elementByteSize;
    const element = new constructor(this.buffer, offset);
    return ok(element);
  }
}
