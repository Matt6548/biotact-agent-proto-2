// Source frame numbers inclusive. Registered before inference at
// https://github.com/Matt6548/biotact-agent-proto-2/issues/43#issuecomment-7730962885
// Wikimedia Commons, Sdcsabac, CC BY-SA 4.0. No media in the repository.
export const holdout=[
  {name:"Oi",file:"Oi_zuki,_prednji_plan.webm",dir:"8/8b",frames:247,
   fileHash:"998d4ecf23b75674441b80a3d8f90a2f4f8f26c2a9e63e4fc1dd0883532c71ca",
   i420:"b233b1ed621d526d8c2c133c803a6793d2958adaff288a6e4337adb86a08ef8c",
   windows:[[0,39,"prepare"],[40,61,"rest"],[62,78,"L"],[79,99,"R"],[100,113,"step"],
     [114,131,"L"],[132,142,"step"],[143,161,"R"],[162,175,"step"],[176,195,"L"],[196,246,"hold"]]},
  {name:"Kizami",file:"Kizami_zuki,_prednji_plan.webm",dir:"1/1c",frames:411,
   fileHash:"ed2b764642d3637bc7d5d54f26e98c2c1d7988dfd4a4a77e587b85f6b7ca242a",
   i420:"1d90a0c2ae33c19779d516abccd8c99888ae6ebe4021d83731c06b1025546d82",
   windows:[[0,27,"rest"],[28,43,"L"],[44,50,"hold"],[51,64,"return"],[65,101,"rest"],
     [102,117,"L"],[118,134,"hold"],[135,150,"return"],[151,198,"rest"],[199,267,"switch"],
     [268,310,"rest"],[311,326,"R"],[327,333,"hold"],[334,350,"return"],[351,387,"rest"],
     [388,404,"R"],[405,410,"hold"]]},
  {name:"Shodan",file:"Karate,_Hean_Shodan.webm",dir:"e/ec",frames:708,
   fileHash:"5bce935184091c059808788b9cddc50ec04c621c36febfb5fe5c1b7d5b20b426",
   i420:"297e8ac05fd10a8906a46bb573cef271ae45e1e70595f8e68cd586b08e2a8319",
   windows:[[400,415,"turn"],[416,435,"back"],[436,457,"back"],[458,480,"back"],[481,511,"back"]]},
];

export function segment(clip) {
  const offset=clip.windows[0][0], end=clip.windows.at(-1)[1];
  if(offset<0 || end>=clip.frames || end<offset)throw Error("outside source");
  return {offset,frames:end-offset+1,
    windows:clip.windows.map(([a,b,label])=>[a-offset,b-offset,label])};
}
