import {
  BYTE_SIZE,
  FLOAT_BYTE_SIZE,
  INT_BYTE_SIZE,
  SHORT_BYTE_SIZE,
  UNSIGNED_BYTE_SIZE,
  UNSIGNED_INT_BYTE_SIZE,
  UNSIGNED_SHORT_BYTE_SIZE,
} from "./consts";

export function sizeof(type: number): number {
  switch (type) {
    case WebGLRenderingContext.FLOAT:
      return FLOAT_BYTE_SIZE;
    case WebGLRenderingContext.INT:
      return INT_BYTE_SIZE;
    case WebGLRenderingContext.UNSIGNED_INT:
      return UNSIGNED_INT_BYTE_SIZE;
    case WebGLRenderingContext.SHORT:
      return SHORT_BYTE_SIZE;
    case WebGLRenderingContext.UNSIGNED_SHORT:
      return UNSIGNED_SHORT_BYTE_SIZE;
    case WebGLRenderingContext.BYTE:
      return BYTE_SIZE;
    case WebGLRenderingContext.UNSIGNED_BYTE:
      return UNSIGNED_BYTE_SIZE;
    default:
      throw new Error(`unsupported attribute type: ${type}`);
  }
}
