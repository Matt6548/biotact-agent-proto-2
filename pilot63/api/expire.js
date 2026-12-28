import {neon} from "@neondatabase/serverless";
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'||!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)return res.status(403).end();
 try{const sql=neon(process.env.S63_WRITE);await sql`select rpc.s63_purge()`;return res.status(204).end()}
 catch{return res.status(503).end()}
}
