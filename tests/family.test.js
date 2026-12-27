import test from "node:test";
import assert from "node:assert/strict";
import {family} from "../src/air/family.js";
const fixture=()=>{
  const data=new Map();
  return {data,store:family({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)})};
};
test("family saves are opt-in, anonymous and never restore an erased slot on a late finish",()=>{
  const {data,store}=fixture();
  assert.equal(store.read("moon"),null);
  assert.equal(data.size,0);
  store.create("moon");store.create("sun");
  assert(store.save("moon",1271.2));
  assert.deepEqual(store.create("moon"),{ms:1271,sessions:1});
  assert.deepEqual(store.read("sun"),{ms:0,sessions:0});
  assert(store.erase("moon"));
  assert(!store.save("moon",31));
  assert.equal(data.size,1);
  assert.throws(()=>store.create("player@example.invalid"));
});
test("family refuses damaged saves and non-finite session time",()=>{
  const {data,store}=fixture();
  store.create("star");assert(!store.save("star",Infinity));
  data.set([...data.keys()][0],'{"ms":-500,"sessions":3}');
  assert.throws(()=>store.read("star"));
  assert(store.erase("star"));
});
