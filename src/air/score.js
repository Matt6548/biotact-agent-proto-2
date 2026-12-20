// An original pentatonic miniature. No recordings or external audio.
// Generate once on demand. Both the film and the page use the same samples.
const tau=2*Math.PI;
export function soundtrack(rate=24000) {
  const buffer=new Float32Array(15*rate);
  function bell(start,hz,gain) {
    const offset=Math.round(start*rate);
    for(let i=offset;i<Math.min(buffer.length,offset+rate*5);i++){
      const t=(i-offset)/rate, angle=tau*hz*t;
      const strike=(1-Math.exp(-t*78))*Math.exp(-t*1.26);
      buffer[i]+=gain*strike*(Math.sin(angle)+.27*Math.sin(2.004*angle)+.15*Math.sin(3.01*angle)*Math.exp(-t*3));
    }
  }
  for (const note of [[0,146.83,.23],[.09,220,.12],[1.35,293.66,.16],[2.64,329.63,.14],
    [3.22,440,.15],[5.58,392,.16],[6.75,220,.2],[7.32,293.66,.14],[8.24,329.63,.14],
    [10.06,146.83,.24],[11.33,220,.17],[12.04,293.66,.16],[12.65,587.33,.085]]) bell(...note);
  let seed=6521,breeze=0,deep=0;
  for(let i=0;i<buffer.length;i++){
    const t=i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    breeze+=.11*(seed/2147483648-1-breeze);
    deep+=.035*(breeze-deep);
    const wave=(at,width)=>Math.exp(-(((t-at)/width)**2));
    // Cloth leads, air follows the glove, then there is a quiet gap for smoke.
    const snap=t-9.36;
    const silk=(breeze-deep)*(.11*wave(4.76,.24)+.38*wave(9.32,.063)+.19*wave(9.85,.11));
    const bass=.22*wave(9.394,.093)*Math.sin(tau*(108*snap-123*snap*snap));
    buffer[i]+=deep*(.085+.36*wave(4.87,.25)+.88*wave(9.40,.115))+
      silk+bass+.16*breeze*wave(9.51,.054);
    buffer[i]*=Math.min(1,t*4,(15-t)*1.7);
  }
  return buffer;
}
