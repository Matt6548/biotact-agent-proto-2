import assert from "node:assert/strict";
import test from "node:test";
import { originalWorkerOptions } from "../src/vision/original-delegate.js";

test("original practice uses CPU for lightweight and confirmed software rendering only", () => {
  assert.deepEqual(originalWorkerOptions({dataset:{rendererKind:"fallback"}}), {delegate:"CPU"});
  for (const [name, expected] of [
    ["ANGLE (Google, Vulkan SwiftShader Device)", {delegate:"CPU"}],
    ["llvmpipe (LLVM)", {delegate:"CPU"}], ["Adreno (TM) 618", {}], [null, {}],
  ]) {
    const gl = {getExtension:()=>name && {UNMASKED_RENDERER_WEBGL:1}, getParameter:()=>name};
    const target = {dataset:{rendererKind:"webgl"}, querySelector:()=>({getContext:()=>gl})};
    assert.deepEqual(originalWorkerOptions(target), expected);
  }
});
