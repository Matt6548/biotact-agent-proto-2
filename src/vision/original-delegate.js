// Keep the existing automatic selection on hardware WebGL. Software GL would
// otherwise run both the neural graph and candle rasterization on the host CPU.
export function originalWorkerOptions(target) {
  if (target.dataset.rendererKind === "fallback") return {delegate: "CPU"};
  const gl = target.querySelector("canvas")?.getContext("webgl2");
  const debug = gl?.getExtension("WEBGL_debug_renderer_info");
  if (!debug) return {};
  const name = gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  return /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(name)
    ? {delegate: "CPU"} : {};
}
