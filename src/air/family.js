// Anonymous, manually selected saves on this browser. No global active member,
// birth dates, contact details, motion samples, scores or calendar timestamps.
export const slots=["sun","moon","star"];
const maxTime=365*24*60*60*1000;
const key=id=>{
  if(!slots.includes(id))throw new TypeError("Unknown device slot");
  return "svecha.device.v1."+id;
};
export function family(storage){
  function read(id){
    const text=storage.getItem(key(id));
    if(text===null)return null;
    const value=JSON.parse(text);
    if(!Number.isSafeInteger(value?.ms)||value.ms<0||value.ms>maxTime||
      !Number.isSafeInteger(value.sessions)||value.sessions<0||value.sessions>1000000)
      throw Error("Invalid local save");
    return {ms:value.ms,sessions:value.sessions};
  }
  function create(id){
    if(read(id)===null)storage.setItem(key(id),JSON.stringify({ms:0,sessions:0}));
    return read(id);
  }
  function save(id,delta){
    const row=read(id);
    if(!row||!Number.isFinite(delta)||delta<1)return false;
    row.ms=Math.min(maxTime,row.ms+Math.floor(delta));
    row.sessions=Math.min(1000000,row.sessions+1);
    storage.setItem(key(id),JSON.stringify(row));
    return true;
  }
  function erase(id){
    storage.removeItem(key(id));
    return storage.getItem(key(id))===null;
  }
  return {read,create,save,erase};
}
