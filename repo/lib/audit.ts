import { supabase } from '@/lib/supabase/client';

interface AuditParams {
  action: string;
  module: string;
  description?: string;
  entity_type?: string;
  entity_id?: string;
  metadata?: Record<string, unknown>;
  user_id?: string;
  user_email?: string;
}

export async function logAudit(params: AuditParams): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      user_id: params.user_id ?? null,
      user_email: params.user_email ?? null,
      action: params.action,
      module: params.module,
      description: params.description ?? null,
      entity_type: params.entity_type ?? null,
      entity_id: params.entity_id ?? null,
      metadata: params.metadata ?? null,
    });
  } catch {
    // Audit logging should never break the main operation
  }
}
