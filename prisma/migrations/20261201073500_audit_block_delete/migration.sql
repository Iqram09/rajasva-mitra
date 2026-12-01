-- Extend the append-only guard to DELETE as well as UPDATE.
-- The application never deletes applications, audit events or decisions.
DROP TRIGGER IF EXISTS "WorkflowEvent_append_only" ON "WorkflowEvent";
CREATE TRIGGER "WorkflowEvent_append_only"
  BEFORE UPDATE OR DELETE ON "WorkflowEvent"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

DROP TRIGGER IF EXISTS "Decision_append_only" ON "Decision";
CREATE TRIGGER "Decision_append_only"
  BEFORE UPDATE OR DELETE ON "Decision"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();
