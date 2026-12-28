import { DenseSlotMap } from "./denseslotmap";
import { unwrap } from "@opendungeon/result";
import { describe, expect, test } from "bun:test";

describe.concurrent("DenseSlotMap", () => {
  test("create adds element", () => {
    const map = new DenseSlotMap(1, 1);
    expect(map.count).toBe(0);

    unwrap(map.create(new Uint8Array([1])));
    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));
  });

  test("create reuses empty slot", () => {
    const map = new DenseSlotMap(1, 3);
    const firstSlot = unwrap(map.create(new Uint8Array([1])));
    unwrap(map.create(new Uint8Array([2])));
    unwrap(map.create(new Uint8Array([3])));

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));

    const reusedSlot = unwrap(map.create(new Uint8Array([4])));
    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([3, 2, 4]));
    expect(reusedSlot).toBe(firstSlot);
  });

  test("create rejects at capacity", () => {
    const map = new DenseSlotMap(1, 1);
    unwrap(map.create(new Uint8Array([1])));
    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));

    const result = map.create(new Uint8Array([2]));
    expect(result.ok).toBe(false);
  });

  test("delete single element map", () => {
    const map = new DenseSlotMap(1, 3);
    const slot = unwrap(map.create(new Uint8Array([1])));

    expect(map.count).toBe(1);
    expect(map.bytes).toEqual(new Uint8Array([1]));
    expect(map.delete(slot).ok).toBe(true);
    expect(map.count).toBe(0);
    expect(map.bytes).toEqual(new Uint8Array([]));
  });

  test("delete last shortens bytes", () => {
    const map = new DenseSlotMap(1, 3);
    unwrap(map.create(new Uint8Array([1])));
    unwrap(map.create(new Uint8Array([2])));
    const lastSlot = unwrap(map.create(new Uint8Array([3])));

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(lastSlot).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([1, 2]));
  });

  test("delete rearranges bytes", () => {
    const map = new DenseSlotMap(1, 3);
    const firstSlot = unwrap(map.create(new Uint8Array([1])));
    unwrap(map.create(new Uint8Array([2])));
    unwrap(map.create(new Uint8Array([3])));

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));
  });

  test("delete nulls slot", () => {
    const map = new DenseSlotMap(1, 3);
    const firstSlot = unwrap(map.create(new Uint8Array([1])));
    unwrap(map.create(new Uint8Array([2])));
    unwrap(map.create(new Uint8Array([3])));

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot).ok).toBe(true);
    expect(map.get(firstSlot).ok).toBe(false);
  });

  test("get new slot", () => {
    const map = new DenseSlotMap(1, 1);
    const slot = unwrap(map.create(new Uint8Array([1])));
    const basic = unwrap(map.get(slot));
    expect(basic.at(0)).toBe(1);
  });

  test("get reused slot", () => {
    const map = new DenseSlotMap(1, 3);
    const firstSlot = unwrap(map.create(new Uint8Array([1])));
    unwrap(map.create(new Uint8Array([2])));
    unwrap(map.create(new Uint8Array([3])));

    expect(map.count).toBe(3);
    expect(map.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(map.delete(firstSlot).ok).toBe(true);
    expect(map.count).toBe(2);
    expect(map.bytes).toEqual(new Uint8Array([3, 2]));

    const slot = unwrap(map.create(new Uint8Array([4])));
    const basic = unwrap(map.get(slot));
    expect(basic.at(0)).toBe(4);
  });

  test("get nonexistent slot", () => {
    const map = new DenseSlotMap(1, 1);
    const result = map.get(0);
    expect(result.ok).toBe(false);
  });
});
