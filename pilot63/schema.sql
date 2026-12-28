-- Run as the owner in the dedicated pilot database with two restricted login roles.
create schema if not exists pilot;
create schema if not exists rpc;
revoke all on schema pilot from public,s63_ingest,s63_report;
revoke all on schema rpc from public;
grant usage on schema rpc to s63_ingest,s63_report;
create table if not exists pilot.invites(
 slot text primary key check(slot ~ '^(P(0[1-9]|1[0-9]|20)|Q00)$'),
 digest text not null unique check(length(digest)=64),
 expires_at timestamptz not null, disabled boolean not null default false,
 owner_hash text check(length(owner_hash)=64)
);
create table if not exists pilot.runs(
 slot text primary key references pilot.invites(slot),
 version integer not null check(version between 1 and 200),
 payload text not null check(length(payload)<=86), consent_version text not null default 'v63.1',
 created_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
create or replace function rpc.s63_purge() returns integer
language plpgsql security definer set search_path=pg_catalog as $$
declare n integer;
begin
 update pilot.invites set disabled=true,owner_hash=null where slot in (select slot from pilot.runs where created_at<=now()-interval '14 days');
 delete from pilot.runs where created_at<=now()-interval '14 days';
 get diagnostics n=row_count;
 return n;
end $$;
create or replace function rpc.s63_collect(s text, invite_hash text, browser_hash text, action text, revision integer, code text)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare
 a pilot.invites%rowtype; prev pilot.runs%rowtype; bits text[]; oldbits text[];
 today integer := (now() at time zone 'Asia/Tashkent')::date-date '1970-01-01';
begin
 if browser_hash is null or browser_hash !~ '^[0-9a-f]{64}$' then return 'denied'; end if;
 select * into a from pilot.invites where slot=s and digest=invite_hash for update;
 if not found or (a.owner_hash is not null and a.owner_hash<>browser_hash) then return 'denied'; end if;
 if action='withdraw' then
   update pilot.invites set disabled=true,owner_hash=null where slot=s;
   delete from pilot.runs where slot=s;
   return 'removed';
 end if;
 if a.disabled or a.expires_at<now() or action is distinct from 'save' or revision is null or revision not between 1 and 200 then return 'denied'; end if;
 if code is null or length(code)>86 or code !~ '^S63\.(P(0[1-9]|1[0-9]|20)|Q00)\.[TC]\.[0-9]{5}\.(-1|[0-9]{1,5})\.[0-3]\.[0-9]{1,3}\.[0-9]{1,5}\.[LSTF]\.[?NY]\.[?GABDO]\.[?NY]\.[01]$' then return 'invalid'; end if;
 bits=string_to_array(code,'.');
 if bits[2]<>s or bits[4]::int>today or bits[4]::int<today-13 or bits[5]::int>bits[8]::int or bits[8]::int>60000 or bits[6]::int>bits[7]::int or (bits[6]='3')<>(bits[9]='F') or (bits[5]='-1' and bits[6]<>'0') or (bits[13]='1' and today<bits[4]::int+7) then return 'invalid'; end if;
 select * into prev from pilot.runs where slot=s;
 if found then
   if prev.created_at<=now()-interval '14 days' then return 'expired'; end if;
   oldbits=string_to_array(prev.payload,'.');
   if bits[1:9]<>oldbits[1:9] or bits[13]<oldbits[13] then return 'conflict'; end if;
   if prev.payload=code then return 'saved'; end if;
   if revision<=prev.version then return 'conflict'; end if;
   update pilot.runs set payload=code,version=revision,changed_at=now() where slot=s;
 else
   update pilot.invites set owner_hash=browser_hash where slot=s;
   insert into pilot.runs(slot,version,payload) values(s,revision,code);
 end if;
 return 'saved';
end $$;
revoke all on function rpc.s63_collect(text,text,text,text,integer,text) from public,s63_report;
revoke all on function rpc.s63_purge() from public,s63_report;
grant execute on function rpc.s63_collect(text,text,text,text,integer,text),rpc.s63_purge() to s63_ingest;
create or replace view pilot.results as
select slot, b[3] as device,b[4]::integer as start_day,b[5]::integer as response_ms,
 b[6]::integer as flames,b[7]::integer as attempts,b[8]::integer as elapsed_ms,b[9] as ending,
 b[10] as helped,b[11] as friction,b[12] as again,(b[13]='1') as day7,
 changed_at,created_at+interval '14 days' as expires
from (select r.*, string_to_array(payload,'.') b from pilot.runs r where slot<>'Q00' and created_at>now()-interval '14 days') x;
grant usage on schema pilot to s63_report;
revoke all on all tables in schema pilot from public,s63_ingest,s63_report;
grant select on pilot.results to s63_report;
