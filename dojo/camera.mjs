import {AirGuide} from './motion.mjs';
import {pose} from './scene.mjs';

export function camera(video,receive,failed){
  const eye=new AirGuide(),tiny=document.createElement('canvas');
  tiny.width=16;tiny.height=12;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  let alive=true,worker,stream,timer,handle,lastTime=-1,light=120,edge=480,stamp=0;
  function stop(){
    if(!alive)return;
    alive=false;clearTimeout(timer);cancelAnimationFrame(handle);
    worker?.terminate();stream?.getTracks().forEach(t=>t.stop());
    video.pause();video.srcObject=null;eye.reset();
  }
  function error(){if(alive){stop();failed()}}
  function watch(ms){clearTimeout(timer);timer=setTimeout(error,ms)}
  function sample(){
    ctx.drawImage(video,0,0,16,12);
    const pix=ctx.getImageData(0,0,16,12).data;
    let sum=0;
    for(let i=0;i<pix.length;i+=4)sum+=.21*pix[i]+.72*pix[i+1]+.07*pix[i+2];
    return sum/(16*12);
  }
  async function frame(){
    if(!alive)return;
    if(video.readyState<2||video.currentTime===lastTime||performance.now()-stamp<32){
      handle=requestAnimationFrame(frame);return;
    }
    try{
      lastTime=video.currentTime;stamp=performance.now();light=sample();
      const w=video.videoWidth,h=video.videoHeight,k=Math.min(1,edge/Math.max(w,h));
      const bitmap=await createImageBitmap(video,{resizeWidth:Math.round(k*w),resizeHeight:Math.round(k*h),resizeQuality:'low'});
      if(!alive){bitmap.close();return}
      worker.postMessage({type:'frame',bitmap,timestampMs:stamp},[bitmap]);
    }catch{error()}
  }
  async function open(){
    try{
      watch(35000);
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}});
      if(!alive){media.getTracks().forEach(t=>t.stop());return}
      stream=media;media.getVideoTracks()[0].onended=error;
      video.srcObject=stream;await video.play();if(!alive)return;
      worker=new Worker(pose,{type:'module'});worker.onerror=error;
      worker.onmessage=({data:d})=>{
        if(!alive)return;
        if(d.type==='ready'){watch(6000);frame();return}
        if(d.type!=='result'){error();return}
        watch(6000);
        if(d.inferenceMs>95)edge=320;
        else if(d.inferenceMs<42&&edge<480)edge+=8;
        const result=eye.read(d.landmarks,d.timestampMs,performance.now(),light,video.videoWidth/video.videoHeight);
        receive(result);if(alive)handle=requestAnimationFrame(frame);
      };
      // This legacy screen has no delegate selector. Use the same reliable
      // cold-start default as Summit on devices with software graphics.
      worker.postMessage({type:'init',delegate:'CPU'});
    }catch{error()}
  }
  open();return {stop,reset:()=>eye.reset()};
}
