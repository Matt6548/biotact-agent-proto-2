import {AirGuide} from '../temple/motion.mjs';
import {pose} from '../temple/scene.mjs';


// Keep a single bitmap in flight. If inference overruns a capture, the next
// frame samples the live source; never queue old wrist positions.
export function camera(video,receive,failed,useGPU=false){
  const eye=new AirGuide(),tiny=document.createElement('canvas');
  tiny.width=16;tiny.height=12;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  let alive=true,worker,stream,timer,handle,frameId,light=120,edge=480,stamp=-1000,busy=false;
  let prev=-1,epoch=0,sentEpoch=0,lastLight=-1000;
  const times=[];
  function reset(){eye.reset();epoch++;times.length=0}
  function stop(){
    if(!alive)return;
    alive=false;clearTimeout(timer);cancelAnimationFrame(handle);
    if(frameId!=null)video.cancelVideoFrameCallback?.(frameId);
    worker?.terminate();stream?.getTracks().forEach(track=>track.stop());
    video.pause();video.srcObject=null;reset();
  }
  function error(){if(alive){stop();failed()}}
  function watch(ms){clearTimeout(timer);timer=setTimeout(error,ms)}
  function brightness(){
    ctx.drawImage(video,0,0,16,12);
    const pix=ctx.getImageData(0,0,16,12).data;
    let sum=0;
    for(let i=0;i<pix.length;i+=4)sum+=.21*pix[i]+.72*pix[i+1]+.07*pix[i+2];
    return sum/(16*12);
  }
  async function frame(){
    if(!alive)return;
    if(video.requestVideoFrameCallback)frameId=video.requestVideoFrameCallback(frame);
    else handle=requestAnimationFrame(frame);
    const now=performance.now();
    if(document.hidden||busy||video.readyState<2||video.currentTime===prev||now-stamp<25)return;
    try{
      busy=true;prev=video.currentTime;stamp=now;sentEpoch=epoch;
      if(now-lastLight>=250){light=brightness();lastLight=now}
      const w=video.videoWidth,h=video.videoHeight,k=Math.min(1,edge/Math.max(w,h));
      const bitmap=await createImageBitmap(video,{resizeWidth:Math.round(k*w),resizeHeight:Math.round(k*h),resizeQuality:'low'});
      if(!alive||sentEpoch!==epoch||document.hidden){bitmap.close();busy=false;return}
      worker.postMessage({type:'frame',bitmap,timestampMs:stamp},[bitmap]);
    }catch{error()}
  }
  async function open(){
    try{
      watch(35000);
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}
      }});
      if(!alive){media.getTracks().forEach(track=>track.stop());return}
      stream=media;media.getVideoTracks()[0].onended=error;
      video.srcObject=stream;await video.play();if(!alive)return;
      worker=new Worker(pose,{type:'module'});worker.onerror=error;
      worker.onmessage=({data:d})=>{
        if(!alive)return;
        if(d.type==='ready'){watch(18000);frame();return}
        if(d.type!=='result'){error();return}
        busy=false;watch(6000);
        if(sentEpoch!==epoch||document.hidden)return;
        if(d.inferenceMs>55)edge=Math.max(320,edge-64);
        else if(d.inferenceMs<30)edge=Math.min(480,edge+8);
        const now=performance.now();
        const result=eye.read(d.landmarks,d.timestampMs,now,light,video.videoWidth/video.videoHeight);
        times.push(now);while(times.length>1&&now-times[0]>1400)times.shift();
        const fps=times.length>=3?1000*(times.length-1)/(now-times[0]):0;
        receive({...result,fps,late:now-d.timestampMs});
      };
      worker.postMessage({type:'init',delegate:useGPU?'AUTO':'CPU'});
    }catch{error()}
  }
  queueMicrotask(open);return {stop,reset};
}
