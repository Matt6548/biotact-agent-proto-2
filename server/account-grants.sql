REVOKE ALL ON SCHEMA svecha_private FROM svecha_gate_v61;
GRANT USAGE ON SCHEMA svecha_rpc TO svecha_gate_v61;
GRANT EXECUTE ON FUNCTION svecha_rpc.admit(text,text,text,text),
  svecha_rpc.consume(text),svecha_rpc.remove_self(uuid,uuid) TO svecha_gate_v61;
