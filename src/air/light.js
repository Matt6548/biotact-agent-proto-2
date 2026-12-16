import drawing from "./candle.svg?raw";

// Each cross-section bends with height. The wick stays anchored as the flame
// shortens under the gust and the upper plume follows the air.
export function lightScene(host) {
  host.innerHTML=drawing;
  const nodes=Object.fromEntries([...host.querySelectorAll("[id]")].map(el=>[el.id,el]));
  const opacity=(el,v)=>el.setAttribute("opacity",v.toFixed(2));
  function draw(state,seconds,age) {
    const {tilt,instability}=state;
    const alive=Math.max(0,1-age*6);
    const flicker=Math.sin(seconds*5)+.4*Math.sin(seconds*11);
    const bend=tilt*95+4*flicker;
    const height=(119+flicker*3)*(1-.26*Math.abs(tilt)-.12*instability)*alive;
    const path=(width,h)=> {
      const y=height*h, x=bend*h*h;
      return 'M0 0 C'+(-width)+' '+(-.2*y)+' '+(.31*x-width)+' '+(-.51*y)+' '+x+' '+(-y)+
        ' C'+(.33*x+width)+' '+(-.54*y)+' '+width+' '+(-.2*y)+' 0 0';
    };
    opacity(nodes.fire,alive);
    if (alive) {
      const shell=path(33,1);
      nodes.edge.setAttribute("d",shell);
      nodes.outer.setAttribute("d",shell);
      nodes.inner.setAttribute("d",path(24,.81));
      nodes.foot.setAttribute("d",path(14,.34));
      nodes.halo.setAttribute("cx",240+bend*.4);
      opacity(nodes.halo,.93+.04*flicker-.19*instability);
    }
    opacity(nodes.coal,Math.exp(-age*1.3));
    opacity(nodes.warmth,alive*(.86-.32*instability));
    opacity(nodes["wax-body"],.52+.48*alive);
    opacity(nodes.reflection,.64*alive);
    const smoke=Math.max(0,Math.min(1,(age-.08)*4))*Math.exp(-age*.93);
    opacity(nodes.vapour,smoke);
    if (smoke>.01) {
      const height=Math.min(200,age*135), wave=14*Math.sin(age*5);
      for (const [strand,k] of [[nodes.strand,1],[nodes.ribbon,-.55]]) {
        const x=state.tilt*height*.26;
        strand.setAttribute("d",'M238 211 C'+(238+k*wave)+' '+(211-.36*height)+' '+(238+x-k*wave*2)+' '+(211-.63*height)+' '+(238+x+wave*k)+' '+(211-height));
      }
    }
  }
  return {draw};
}
