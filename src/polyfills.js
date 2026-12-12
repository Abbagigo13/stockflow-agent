import { Buffer } from "buffer";

if (typeof globalThis !== "undefined") {
  if (!globalThis.global) {
    globalThis.global = globalThis;
  }
  if (!globalThis.Buffer) {
    globalThis.Buffer = Buffer;
  }
}
