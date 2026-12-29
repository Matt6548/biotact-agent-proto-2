// A pattern describes tasks only. No player, time, camera or pointer data.
export const moves=['left','softL','softR','right'];
export const firstPattern='3142';
export const validPattern=s=>typeof s==='string'&&s.length>=3&&s.length<=6&&/^[1-4]+$/.test(s);
export const decode=s=>validPattern(s)?[...s].map(n=>moves[Number(n)-1]):null;
export function patternFrom(history){
  const code=history.filter(m=>m.result==='ok'&&(m.sign===1||m.sign===-1))
    .slice(-6).map(m=>m.sign<0?(m.out?'1':'2'):(m.out?'4':'3')).join('');
  return validPattern(code)?code:null;
}
export function echoLink(code,lang){
  if(!validPattern(code)||!['ru','uz','en'].includes(lang))throw new Error('Invalid pattern');
  return 'https://svecha-summit-72.vercel.app/summit/?lang='+lang+'&mode=echo#'+code;
}
