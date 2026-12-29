import {AirGuide} from '../temple/motion.mjs';
import {pose} from '../temple/scene.mjs';
import {FrameGate} from './frames.mjs';
export function camera(video,receive,failed,useGPU=false){
  const eye=new AirGuide(),tiny=document.createElement('canvas');
  tiny.width=16;tiny.height=12;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  let alive=true,worker,stream,timer,handle,frameId,light=120,edge=480,stamp=-1000;
  let gate=new FrameGate(),delegate='CPU';
  let epoch=0,sentEpoch=0,lastLight=-1000;
  const times=[];
  function reset(){eye.reset();gate.reset();epoch++;times.length=0}
  function stop(){
    if(!alive)return;
    alive=false;clearTimeout(timer);cancelAnimationFrame(handle);
    if(frameId!=null)video.cancelVideoFrameCallback?.(frameId);
    worker?.terminate();stream?.getTracks().forEach(track=>track.stop());
    video.pause();video.srcObject=null;reset();
  }
  function error(){if(alive){stop();failed()}}
  function watch(ms,action=error){clearTimeout(timer);timer=setTimeout(action,ms)}
  function brightness(){
    ctx.drawImage(video,0,0,16,12);
    const pix=ctx.getImageData(0,0,16,12).data;
    let sum=0;
    for(let i=0;i<pix.length;i+=4)sum+=.21*pix[i]+.72*pix[i+1]+.07*pix[i+2];
    return sum/(16*12);
  }
  function frame(source,meta){
    if(!alive||source!==worker)return;
    if(video.requestVideoFrameCallback)frameId=video.requestVideoFrameCallback((_,data)=>frame(source,data));
    else handle=requestAnimationFrame(()=>frame(source));
    if(document.hidden||video.readyState<2)return;
    gate.see(meta?.mediaTime??video.currentTime,performance.now());
    pump();
  }
  async function pump(){
    if(!alive||document.hidden||video.readyState<2)return;
    const source=worker,now=performance.now(),fresh=gate.take(now);
    if(!fresh)return;
    try{
      stamp=fresh.at;sentEpoch=epoch;
      if(now-lastLight>=250){light=brightness();lastLight=now}
      const w=video.videoWidth,h=video.videoHeight,k=Math.min(1,edge/Math.max(w,h));
      const bitmap=await createImageBitmap(video,{resizeWidth:Math.round(k*w),resizeHeight:Math.round(k*h),resizeQuality:'low'});
      if(!alive||worker!==source){bitmap.close();return}
      if(sentEpoch!==epoch||document.hidden){bitmap.close();gate.release();pump();return}
      worker.postMessage({type:'frame',bitmap,timestampMs:stamp},[bitmap]);
    }catch{if(worker===source)error()}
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
      detect(useGPU?'AUTO':'CPU');
    }catch{error()}
  }
  function detect(requested){
    try{
      watch(35000);
      const source=new Worker(pose,{type:'module'});
      worker=source;
      source.onerror=()=>{if(worker===source)error()};
      source.onmessage=({data:d})=>{
        if(!alive||source!==worker)return;
        if(d.type==='ready'){
          delegate=d.delegate==='GPU'?'GPU':'CPU';
          if(requested==='AUTO'&&delegate==='GPU'){
            // Some GPU drivers report a ready graph but never deliver a pose.
            // Try the same local model once on CPU, keeping the original track.
            watch(6000,()=>{
              if(!alive||source!==worker)return;
              cancelAnimationFrame(handle);
              if(frameId!=null)video.cancelVideoFrameCallback?.(frameId);
              source.terminate();worker=null;reset();gate=new FrameGate();
              if(document.hidden){error();return}
              detect('CPU');
            });
          }else watch(18000);
          if(video.requestVideoFrameCallback)frameId=video.requestVideoFrameCallback((_,data)=>frame(source,data));
          else frame(source);
          return;
        }
        if(d.type!=='result'){error();return}
        gate.release(d.inferenceMs);watch(6000);
        if(sentEpoch!==epoch||document.hidden){pump();return}
        if(d.inferenceMs>55)edge=Math.max(320,edge-64);
        else if(d.inferenceMs<30)edge=Math.min(480,edge+8);
        const now=performance.now();
        const result=eye.read(d.landmarks,d.timestampMs,now,light,video.videoWidth/video.videoHeight);
        if(now-d.timestampMs<=180)times.push(now);
        while(times.length&&now-times[0]>1400)times.shift();
        const fps=times.length>=3?1000*(times.length-1)/(now-times[0]):0;
        receive({...result,fps,delegate,late:now-d.timestampMs});
        pump();
      };
      source.postMessage({type:'init',delegate:requested});
    }catch{error()}
  }
  queueMicrotask(open);return {stop,reset};
}
