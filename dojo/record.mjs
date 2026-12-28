// Compact, human-transferable records. These are self-reports, not authenticated scores.
export const validId=id=>/^P(0[1-9]|1[0-9]|20)$/.test(id);
export const day=(ms=Date.now())=>Math.floor((ms+18000000)/86400000);
export const dateLabel=d=>new Date(d*86400000).toISOString().slice(0,10);
export const nowDay=()=>day();
export function startRecord(id,device){
  return {id,device,start:day(),first:-1,hits:0,tries:0,elapsed:0,why:'L',help:'?',issue:'?',again:'?',back:0};
}
export function encode(r){
  return ['S62',r.id,r.device,r.start,r.first,r.hits,r.tries,r.elapsed,r.why,r.help,r.issue,r.again,r.back].join('.');
}
export function parse(s){
  if(typeof s!=='string'||s.length>86)return null;
  const [tag,id,device,date,first,hits,tries,elapsed,why,help,issue,again,back]=s.trim().split('.');
  const r={id,device,start:+date,first:+first,hits:+hits,tries:+tries,elapsed:+elapsed,why,help,issue,again,back:+back};
  const num=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  if(tag!=='S62'||!validId(id)||!['T','C'].includes(device)||!num(r.start,20000,day())||
    !num(r.first,-1,60000)||!num(r.hits,0,3)||!num(r.tries,0,999)||!num(r.elapsed,0,60000)||
    r.first>r.elapsed||r.hits>r.tries||(r.first<0&&r.hits>0)||!['L','S','T','F'].includes(why)||
    (why==='F')!==(r.hits===3)||(why==='T'&&r.elapsed!==60000)||
    !['?','Y','N'].includes(help)||!['?','G','A','B','D','O'].includes(issue)||
    !['?','Y','N'].includes(again)||!num(r.back,0,1)||(r.back&&day()<r.start+7)||encode(r)!==s.trim())return null;
  return r;
}
export function qualify(r){return r?.help==='N'&&r.first>=0&&r.first<=60000}
export function returned(r,at=day()){
  if(!r||!r.back||at<r.start+7)return false;
  return true;
}
export function sameFirst(a,b){
  return ['id','device','start','first','hits','tries','elapsed','why'].every(k=>a[k]===b[k]);
}
