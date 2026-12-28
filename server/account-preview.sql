-- Preview only. Run once as neondb_owner on the isolated preview-access branch.
-- Create the non-admin login scoped to the empty svecha_rpc schema separately.
CREATE SCHEMA svecha_rpc;
CREATE SCHEMA svecha_private;
REVOKE ALL ON SCHEMA svecha_rpc, svecha_private FROM PUBLIC;
CREATE TABLE svecha_private.buckets(
  key text PRIMARY KEY, until_at timestamptz NOT NULL, used integer NOT NULL
);
CREATE INDEX ON svecha_private.buckets(until_at);
CREATE TABLE svecha_private.challenges(
  digest text PRIMARY KEY, until_at timestamptz NOT NULL, remaining int NOT NULL
);
CREATE INDEX ON svecha_private.challenges(until_at);

CREATE FUNCTION svecha_private.take(k text, cap int, span interval) RETURNS boolean
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE n int;
BEGIN
  INSERT INTO svecha_private.buckets AS b VALUES(k,now()+span,1)
  ON CONFLICT (key) DO UPDATE SET
    used = CASE WHEN b.until_at<=now() THEN 1 ELSE least(cap+1,b.used+1) END,
    until_at = CASE WHEN b.until_at<=now() THEN now()+span ELSE b.until_at END
  RETURNING used INTO n;
  RETURN n<=cap;
END $$;

-- Arguments are keyed digests only. No email, code, session token or IP in these tables.
CREATE FUNCTION svecha_rpc.admit(op text, ip text, recipient text, challenge text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF op IS NULL OR op NOT IN ('send','verify') OR
    coalesce(ip,'') !~ '^[0-9a-f]{64}$' OR coalesce(recipient,'') !~ '^[0-9a-f]{64}$' OR
    coalesce(challenge,'') !~ '^[0-9a-f]{64}$' THEN RETURN 400; END IF;
  IF NOT svecha_private.take('all:'||op,CASE WHEN op='send' THEN 30 ELSE 120 END,interval '1 minute')
     THEN RETURN 429; END IF;
  DELETE FROM svecha_private.buckets WHERE until_at<=now();
  DELETE FROM svecha_private.challenges WHERE until_at<=now();
  IF NOT svecha_private.take('ip:'||op||ip,CASE WHEN op='send' THEN 8 ELSE 20 END,interval '1 minute')
     THEN RETURN 429; END IF;
  IF op='send' THEN
    IF NOT svecha_private.take('mail:'||recipient,2,interval '1 minute') OR
       NOT svecha_private.take('hour:'||recipient,6,interval '1 hour') OR
       NOT svecha_private.take('outbound',100,interval '1 hour') THEN RETURN 429; END IF;
    INSERT INTO svecha_private.challenges VALUES(challenge,now()+interval '5 minutes',5);
  ELSE
    IF NOT svecha_private.take('check:'||recipient,5,interval '1 minute') THEN RETURN 429; END IF;
    UPDATE svecha_private.challenges SET remaining=remaining-1
      WHERE digest=challenge AND until_at>now() AND remaining>0;
    IF NOT FOUND THEN RETURN 401; END IF;
  END IF;
  RETURN 200;
END $$;

CREATE FUNCTION svecha_rpc.consume(challenge text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH removed AS (DELETE FROM svecha_private.challenges
    WHERE digest=challenge AND until_at>now() AND remaining<5 RETURNING 1)
  SELECT EXISTS(SELECT 1 FROM removed)
$$;

-- Only a verified, ordinary account with two distinct active sessions.
-- IDs are taken from two server-to-server get-session calls, never from the client.
CREATE FUNCTION svecha_rpc.remove_self(previous_id uuid, proof_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  DELETE FROM neon_auth."user" u
  USING neon_auth.session a, neon_auth.session b
  WHERE a.id=previous_id AND b.id=proof_id AND a.id<>b.id
    AND u.id=a."userId" AND u.id=b."userId" AND u."emailVerified" IS TRUE
    AND coalesce(u.role,'user')='user' AND coalesce(u.banned,false)=false
    AND a."impersonatedBy" IS NULL AND b."impersonatedBy" IS NULL
    AND a."expiresAt">now() AND b."expiresAt">now()
    AND b."createdAt">=now()-interval '2 minutes' AND b."createdAt">a."createdAt"
    AND NOT EXISTS(SELECT FROM neon_auth.member m WHERE m."userId"=u.id)
    AND NOT EXISTS(SELECT FROM neon_auth.invitation i WHERE i."inviterId"=u.id);
  RETURN FOUND;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA svecha_private,svecha_rpc FROM PUBLIC;
