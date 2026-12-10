import { CandleRenderer } from "./candle-renderer.js";

import { FallbackCandleTarget } from "./lightweight-target.js";

export function createCandleTarget(container,options={}){
  try{
    const renderer=new CandleRenderer(container,options);
    container.dataset.rendererKind="webgl";
    return renderer;
  }catch(error){
    console.warn("WebGL candle unavailable; using fallback target.",error);
    container.replaceChildren();
    return new FallbackCandleTarget(container);
  }
}
