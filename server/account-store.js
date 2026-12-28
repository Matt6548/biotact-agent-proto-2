import {neon} from "@neondatabase/serverless";
import {createHmac} from "node:crypto";

// This role can only call three narrow functions on the preview branch.
export function store(){
  const url=process.env.SVECHA_PREVIEW_DB;
  const cfg=new URL(url);
  if(cfg.protocol!=="postgresql:"||cfg.username!=="svecha_gate_v61"||!cfg.password||
     cfg.hostname!=="ep-royal-scene-bh2yjxge.c-10.eu-central-1.aws.neon.tech"||
     cfg.pathname!=="/neondb")throw Error("Wrong preview database");
  const sql=neon(url,{fetchOptions:{signal:AbortSignal.timeout(6500),redirect:"error"}});
  // Domain separation for rate-limit identifiers. Never send clear addresses to the limiter.
  const tag=(kind,value)=>createHmac("sha256",cfg.password).update(JSON.stringify(["svecha:61",kind,value])).digest("hex");
  return {
    async admit(op,ip,email,challenge){
      const [row]=await sql`SELECT svecha_rpc.admit(${op},${tag("ip",ip)},${tag("mail",email)},${challenge}) AS status`;
      return row.status;
    },
    async consume(challenge){
      const [row]=await sql`SELECT svecha_rpc.consume(${challenge}) AS accepted`;
      return row.accepted===true;
    },
    async remove(first,second){
      const [row]=await sql`SELECT svecha_rpc.remove_self(${first}::uuid,${second}::uuid) AS removed`;
      return row.removed===true;
    }
  };
}
