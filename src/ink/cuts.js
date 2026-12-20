import {HIT,LENGTH} from "./sound.js";

// Frame numbers in the original artwork. No interpolation of faces or hands.
export const cuts=[
  [0,"hall",0], [3.22,"rain",1], [5.48,"stone",0], [7.88,"stone",1],
  [9.57,"vigil",0], [11.77,"strike",1], [12.09,"rain",3],
  [13.14,"rain",2], [13.71,"strike",2],[14.23,"stone",1],
  [HIT-.36,"strike",2],[HIT-.22,"strike",3],[HIT-.12,"strike",4],
  [HIT,"strike",5],[HIT+.11,"rain",4],[HIT+.41,"strike",6],
  [16.16,"strike",7],[16.29,"strike",8],[16.86,"stone",3],[19.9,"rain",5]
];
export const lines=[
  [.35,3.2,"— Учитель, сколько лет вы обтачивали этот камень?","— Ustoz, bu toshni necha yil yo‘ndingiz?","“Master, how many years did you spend shaping this stone?”"],
  [3.44,5.38,"— Его обточила река.","— Uni daryo yo‘ngan.","“The river shaped it.”"],
  [5.58,7.81,"— А сколько вы учились бить?","— Zarba berishni qancha vaqtda o‘rgandingiz?","“How long did it take to learn to strike?”"],
  [8.09,9.5,"— Один день.","— Bir kun.","“One day.”"],
  [9.88,11.91,"— А остальные годы?","— Qolgan yillar-chi?","“And the rest of those years?”"],
  [17.53,21.26,"— Я учился вовремя останавливаться.","— Vaqtida to‘xtashni o‘rgandim.","“I learned when to stop.”"]
];
export const title=["СВЕЧА","SHAM","CANDLE"];
export function frameAt(seconds,lang=0) {
  const t=Number.isFinite(seconds)?Math.min(LENGTH,Math.max(0,seconds)):0;
  const [at,art,cell]=cuts.findLast(([start])=>start<=t);
  const line=lines.find(([from,to])=>t>=from && t<to);
  return {t,at,art,cell,words:line?.[lang+2]??"",end:t>=21.75};
}
