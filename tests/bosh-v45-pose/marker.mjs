let ctx;
export function readCode(image) {
  ctx ??= new OffscreenCanvas(48, 1).getContext("2d", {willReadFrequently:true});
  ctx.drawImage(image, 0, 2, 48, 1, 0, 0, 48, 1);
  const data=ctx.getImageData(0,0,48,1).data;
  let result=0;
  for(let i=0;i<12;i++) result |= +(data[4*(4*i+2)]>=128) << i;
  return result;
}
