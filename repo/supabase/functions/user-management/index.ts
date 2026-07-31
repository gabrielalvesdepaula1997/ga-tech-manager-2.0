import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.58.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse(401, { error: "Unauthorized" });
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await callerClient.auth.getUser();
    if (userError || !user) {
      return jsonResponse(401, { error: "Unauthorized" });
    }

    const { data: profile } = await callerClient
      .from("user_profiles")
      .select("role, login")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!profile || profile.role !== "owner") {
      return jsonResponse(403, { error: "Forbidden" });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const method = req.method;
    const url = new URL(req.url);
    const action = url.searchParams.get("action");

    // --- 2FA pause endpoint: POST /user-management?action=pause_2fa ---
    if (method === "POST" && action === "pause_2fa") {
      const body = await req.json();
      return handlePause2FA(adminClient, body, user, req);
    }

    // --- 2FA resume endpoint: POST /user-management?action=resume_2fa ---
    if (method === "POST" && action === "resume_2fa") {
      const body = await req.json();
      return handleResume2FA(adminClient, body, user);
    }

    // --- Change password: POST /user-management?action=change_password ---
    if (method === "POST" && action === "change_password") {
      const body = await req.json();
      return handleChangePassword(adminClient, callerClient, body, user, profile.login);
    }

    if (method === "GET") {
      return handleList(adminClient);
    }

    if (method === "POST") {
      const body = await req.json();
      return handleCreate(adminClient, body);
    }

    if (method === "PATCH") {
      const body = await req.json();
      return handleUpdate(adminClient, body, user.id);
    }

    if (method === "DELETE") {
      const body = await req.json();
      return handleDelete(adminClient, body, user.id);
    }

    return jsonResponse(405, { error: "Method not allowed" });
  } catch (err) {
    return jsonResponse(500, { error: (err as Error).message });
  }

  function jsonResponse(status: number, data: unknown) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function handleList(adminClient: ReturnType<typeof createClient>) {
  const { data: profiles, error: profilesError } = await adminClient
    .from("user_profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (profilesError) {
    return jsonResponse(500, { error: profilesError.message });
  }

  const { data: authUsers, error: authError } =
    await adminClient.auth.admin.listUsers();
  if (authError) {
    return jsonResponse(500, { error: authError.message });
  }

  const { data: twofaRows } = await adminClient
    .from("user_2fa")
    .select("user_id, enabled, paused, paused_until, paused_reason");

  const twofaMap = new Map<string, { enabled: boolean; paused: boolean; paused_until: string | null; paused_reason: string | null }>();
  for (const row of twofaRows ?? []) {
    twofaMap.set(row.user_id, {
      enabled: row.enabled,
      paused: row.paused,
      paused_until: row.paused_until,
      paused_reason: row.paused_reason,
    });
  }

  const users = (profiles ?? []).map((p) => {
    const authUser = (authUsers.users ?? []).find((u) => u.id === p.user_id);
    const tf = twofaMap.get(p.user_id);
    return {
      ...p,
      email: authUser?.email ?? "",
      last_sign_in_at: authUser?.last_sign_in_at ?? null,
      two_factor_enabled: tf?.enabled ?? false,
      two_factor_paused: tf?.paused ?? false,
      two_factor_paused_until: tf?.paused_until ?? null,
      two_factor_paused_reason: tf?.paused_reason ?? null,
    };
  });

  return jsonResponse(200, { users });
}

async function handleCreate(
  adminClient: ReturnType<typeof createClient>,
  body: { login?: string; email?: string; password?: string; full_name?: string; role?: string }
) {
  const { login, email, password, full_name, role } = body;

  if (!login || !password) {
    return jsonResponse(400, { error: "Login e senha são obrigatórios" });
  }

  const { data: existing } = await adminClient
    .from("user_profiles")
    .select("id")
    .eq("login", login)
    .maybeSingle();

  if (existing) {
    return jsonResponse(400, { error: "Este login já está em uso" });
  }

  const authEmail = email && email.trim().length > 0
    ? email.trim()
    : `${login}@local.tech`;

  const { data: newUser, error: createError } =
    await adminClient.auth.admin.createUser({
      email: authEmail,
      password,
      email_confirm: true,
    });

  if (createError || !newUser.user) {
    return jsonResponse(400, {
      error: createError?.message ?? "Failed to create user",
    });
  }

  const { error: profileError } = await adminClient
    .from("user_profiles")
    .insert({
      user_id: newUser.user.id,
      login,
      full_name: full_name ?? null,
      role: role ?? "funcionario",
      active: true,
    });

  if (profileError) {
    await adminClient.auth.admin.deleteUser(newUser.user.id);
    return jsonResponse(500, { error: profileError.message });
  }

  return jsonResponse(201, { user: { id: newUser.user.id, login, email: authEmail } });
}

async function handleUpdate(
  adminClient: ReturnType<typeof createClient>,
  body: {
    user_id?: string;
    full_name?: string;
    role?: string;
    active?: boolean;
    login?: string;
  },
  callerId: string
) {
  const { user_id, full_name, role, active, login } = body;

  if (!user_id) {
    return jsonResponse(400, { error: "user_id is required" });
  }

  if (user_id === callerId && active === false) {
    return jsonResponse(400, { error: "Cannot deactivate yourself" });
  }

  const update: Record<string, unknown> = {};
  if (full_name !== undefined) update.full_name = full_name;
  if (role !== undefined) update.role = role;
  if (active !== undefined) update.active = active;

  if (login !== undefined && login.length > 0) {
    const { data: existing } = await adminClient
      .from("user_profiles")
      .select("id")
      .eq("login", login)
      .neq("user_id", user_id)
      .maybeSingle();

    if (existing) {
      return jsonResponse(400, { error: "Este login já está em uso" });
    }
    update.login = login;
  }

  const { error: updateError } = await adminClient
    .from("user_profiles")
    .update(update)
    .eq("user_id", user_id);

  if (updateError) {
    return jsonResponse(500, { error: updateError.message });
  }

  return jsonResponse(200, { success: true });
}

async function handleDelete(
  adminClient: ReturnType<typeof createClient>,
  body: { user_id?: string },
  callerId: string
) {
  const { user_id } = body;

  if (!user_id) {
    return jsonResponse(400, { error: "user_id is required" });
  }

  if (user_id === callerId) {
    return jsonResponse(400, { error: "Cannot delete yourself" });
  }

  const { data: targetProfile } = await adminClient
    .from("user_profiles")
    .select("role")
    .eq("user_id", user_id)
    .maybeSingle();

  if (targetProfile?.role === "owner") {
    return jsonResponse(400, { error: "Cannot delete the owner" });
  }

  const { error: deleteError } =
    await adminClient.auth.admin.deleteUser(user_id);

  if (deleteError) {
    return jsonResponse(500, { error: deleteError.message });
  }

  return jsonResponse(200, { success: true });
}

// --- 2FA Pause ---
async function handlePause2FA(
  adminClient: ReturnType<typeof createClient>,
  body: { target_user_id?: string; reason?: string; duration_minutes?: number },
  adminUser: { id: string; email?: string },
  req: Request
) {
  const { target_user_id, reason, duration_minutes } = body;

  if (!target_user_id) {
    return jsonResponse(400, { error: "target_user_id é obrigatório" });
  }
  if (!reason || reason.trim().length === 0) {
    return jsonResponse(400, { error: "Motivo é obrigatório" });
  }
  if (!duration_minutes || duration_minutes <= 0) {
    return jsonResponse(400, { error: "Duração inválida" });
  }

  const { data: targetProfile } = await adminClient
    .from("user_profiles")
    .select("login, full_name")
    .eq("user_id", target_user_id)
    .maybeSingle();

  if (!targetProfile) {
    return jsonResponse(400, { error: "Usuário não encontrado" });
  }

  const now = new Date();
  const resumesAt = new Date(now.getTime() + duration_minutes * 60_000);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = req.headers.get("user-agent") ?? null;

  // Check if user_2fa row exists
  const { data: existing2fa } = await adminClient
    .from("user_2fa")
    .select("user_id")
    .eq("user_id", target_user_id)
    .maybeSingle();

  if (existing2fa) {
    const { error: updateErr } = await adminClient
      .from("user_2fa")
      .update({
        paused: true,
        paused_until: resumesAt.toISOString(),
        paused_by: adminUser.id,
        paused_reason: reason.trim(),
        paused_at: now.toISOString(),
      })
      .eq("user_id", target_user_id);

    if (updateErr) {
      return jsonResponse(500, { error: updateErr.message });
    }
  } else {
    // User hasn't configured 2FA yet — nothing to pause
    return jsonResponse(400, { error: "Este usuário ainda não configurou 2FA" });
  }

  // Insert audit record
  const { error: auditErr } = await adminClient
    .from("twofa_pause_audit")
    .insert({
      target_user_id,
      admin_user_id: adminUser.id,
      admin_email: adminUser.email ?? null,
      target_login: targetProfile.login,
      reason: reason.trim(),
      duration_minutes,
      resumes_at: resumesAt.toISOString(),
      ip_address: ip,
      user_agent: userAgent,
    });

  if (auditErr) {
    console.error("Audit insert error:", auditErr.message);
  }

  return jsonResponse(200, {
    success: true,
    resumes_at: resumesAt.toISOString(),
    target_login: targetProfile.login,
  });
}

// --- 2FA Resume (manual early resume) ---
async function handleResume2FA(
  adminClient: ReturnType<typeof createClient>,
  body: { target_user_id?: string },
  adminUser: { id: string; email?: string }
) {
  const { target_user_id } = body;
  if (!target_user_id) {
    return jsonResponse(400, { error: "target_user_id é obrigatório" });
  }

  const { error: updateErr } = await adminClient
    .from("user_2fa")
    .update({
      paused: false,
      paused_until: null,
      paused_by: null,
      paused_reason: null,
      paused_at: null,
    })
    .eq("user_id", target_user_id);

  if (updateErr) {
    return jsonResponse(500, { error: updateErr.message });
  }

  // Mark the most recent pause audit as resumed
  await adminClient
    .from("twofa_pause_audit")
    .update({ resumed_at: new Date().toISOString() })
    .eq("target_user_id", target_user_id)
    .is("resumed_at", null)
    .order("paused_at", { ascending: false })
    .limit(1);

  return jsonResponse(200, { success: true });
}

// --- Change Password ---
async function handleChangePassword(
  adminClient: ReturnType<typeof createClient>,
  callerClient: ReturnType<typeof createClient>,
  body: { new_password?: string },
  user: { id: string; email?: string },
  login: string
) {
  const { new_password } = body;
  if (!new_password || new_password.length < 6) {
    return jsonResponse(400, { error: "Senha deve ter no mínimo 6 caracteres" });
  }

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(
    user.id,
    { password: new_password }
  );

  if (updateErr) {
    return jsonResponse(500, { error: updateErr.message });
  }

  // Clear must_change_password flag
  await adminClient
    .from("user_profiles")
    .update({ must_change_password: false, updated_at: now() })
    .eq("user_id", user.id);

  return jsonResponse(200, { success: true });
}

function now(): string {
  return new Date().toISOString();
}
