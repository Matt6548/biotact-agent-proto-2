import {neon} from "@neondatabase/serverless";
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='GET'||!process.env.S63_READ||process.env.VERCEL_ENV!=='preview')return res.status(404).end();
 try {
  const sql=neon(process.env.S63_READ);
  const rows=await sql`select * from pilot.results order by slot`;
  return res.status(200).json({rows});
 }catch{return res.status(503).end()}
}
