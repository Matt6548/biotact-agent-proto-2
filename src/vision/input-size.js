// Local bitmap only; never crop, stretch, upscale or change camera constraints.
export function boundedInputSize(width,height,maxEdge){
 if(![width,height,maxEdge].every(Number.isFinite)||width<1||height<1||maxEdge<1)return null;
 const scale=Math.min(1,Math.floor(maxEdge)/Math.max(width,height));
 if(scale===1)return null;
 return {resizeWidth:Math.max(1,Math.round(width*scale)),resizeHeight:Math.max(1,Math.round(height*scale)),resizeQuality:'medium'};
}
