import { DenseSlotMap } from "./denseslotmap";
import { unwrap } from "@opendungeon/result";
import { describe, expect, test } from "bun:test";

class Basic {
  private view: DataView;

  constructor(buffer: ArrayBuffer, byteOffset: number = 0) {
    this.view = new DataView(buffer, byteOffset, this.byteLength);
  }

  get byteLength(): number {
    return 1;
  }

  get value(): number {
    return this.view.getUint8(0);
  }

  set value(n: number) {
    this.view.setUint8(0, n);
  }
}

describe.concurrent("DenseSlotMap", () => {
  test("create adds element", () => {
    const map = new DenseSlotMap<Basic>(1, 1);
    expect(map.count).toBe(0);

    const { element } = unwrap(map.create(Basic));
    element.value = 1;
    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));
  });

  test("create reuses empty slot", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    const middleSlot = unwrap(map.create(Basic));
    middleSlot.element.value = 2;
    const lastSlot = unwrap(map.create(Basic));
    lastSlot.element.value = 3;

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot.slotIndex).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));

    const reusedSlot = unwrap(map.create(Basic));
    reusedSlot.element.value = 4;
    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([3, 2, 4]));
    expect(reusedSlot.slotIndex).toBe(firstSlot.slotIndex);
  });

  test("create rejects at capacity", () => {
    const map = new DenseSlotMap<Basic>(1, 1);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));

    const result = map.create(Basic);
    expect(result.ok).toBe(false);
  });

  test("delete single element map", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const slot = unwrap(map.create(Basic));
    slot.element.value = 1;

    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));
    expect(map.delete(slot.slotIndex).ok).toBe(true);
    expect(map.count).toBe(0);
    expect(map.bytes).toEqual(new Uint8Array([]));
  });

  test("delete last shortens bytes", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    const middleSlot = unwrap(map.create(Basic));
    middleSlot.element.value = 2;
    const lastSlot = unwrap(map.create(Basic));
    lastSlot.element.value = 3;

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(lastSlot.slotIndex).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([1, 2]));
  });

  test("delete rearranges bytes", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    const middleSlot = unwrap(map.create(Basic));
    middleSlot.element.value = 2;
    const lastSlot = unwrap(map.create(Basic));
    lastSlot.element.value = 3;

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot.slotIndex).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));
  });

  test("delete nulls slot", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    const middleSlot = unwrap(map.create(Basic));
    middleSlot.element.value = 2;
    const lastSlot = unwrap(map.create(Basic));
    lastSlot.element.value = 3;

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot.slotIndex).ok).toBe(true);
    expect(map.get(Basic, firstSlot.slotIndex).ok).toBe(false);
  });

  test("get new slot", () => {
    const map = new DenseSlotMap<Basic>(1, 1);
    const { element, slotIndex } = unwrap(map.create(Basic));
    element.value = 1;
    const basic = unwrap(map.get(Basic, slotIndex));
    expect(basic.value).toBe(1);
  });

  test("get reused slot", () => {
    const map = new DenseSlotMap<Basic>(1, 3);
    const firstSlot = unwrap(map.create(Basic));
    firstSlot.element.value = 1;
    const middleSlot = unwrap(map.create(Basic));
    middleSlot.element.value = 2;
    const lastSlot = unwrap(map.create(Basic));
    lastSlot.element.value = 3;

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot.slotIndex).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));

    const { element, slotIndex } = unwrap(map.create(Basic));
    element.value = 4;
    const basic = unwrap(map.get(Basic, slotIndex));
    expect(basic.value).toBe(4);
  });

  test("get nonexistent slot", () => {
    const map = new DenseSlotMap<Basic>(1, 1);
    const result = map.get(Basic, 0);
    expect(result.ok).toBe(false);
  });
});
