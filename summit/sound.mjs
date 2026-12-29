// Procedural air and wick crackle only. No recordings or external assets.
export function effects(){
  let audio;
  return {
    async wake(){
      try {
        audio??=new AudioContext();
        if(audio.state!=='running')await audio.resume();
        return audio.state==='running';
      }catch{return false}
    },
    stop(){if(audio?.state==='running')audio.suspend().catch(()=>{})},
    play(out=false,ignite=false){
      if(!audio||audio.state!=='running')return;
      const d=ignite?.125:out?.41:.26,t=audio.currentTime;
      const buffer=audio.createBuffer(1,Math.round(audio.sampleRate*d),audio.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(ignite&&i%840>200?.15:1);
      const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
      src.buffer=buffer;filter.type='bandpass';filter.Q.value=.75;
      filter.frequency.setValueAtTime(ignite?3200:out?1200:690,t);
      filter.frequency.exponentialRampToValueAtTime(ignite?760:170,t+d);
      gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(ignite?.075:out?.29:.13,t+.033);
      gain.gain.exponentialRampToValueAtTime(.0001,t+d);
      src.connect(filter).connect(gain).connect(audio.destination);src.start(t);
    }
  };
}
