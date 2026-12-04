import { adminActor, requireAdmin } from "@/lib/auth";
import { apiKeys, recordAudit, sessions, users } from "@/lib/accounts/store";
import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError } from "@/lib/accounts/guard";
import { hashPassword, validatePassword, ValidationError } from "@/lib/accounts/password";
import { publicUser, type UserRole, type UserStatus } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const QUOTA_PRESETS = [100, 500, 1000, 5000];

async function loadUser(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new RequestError(404, "NOT_FOUND", "User tidak ditemukan.");
  const user = await users.findById(id);
  if (!user) throw new RequestError(404, "NOT_FOUND", "User tidak ditemukan.");
  return user;
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const { id } = await context.params;
    const user = await loadUser(id);
    const body = await readJsonBody(request);

    const patch: { role?: UserRole; status?: UserStatus; quota_limit?: number | null; password_hash?: string } = {};
    const changes: Record<string, unknown> = {};

    if (body.role !== undefined) {
      if (body.role !== "free" && body.role !== "premium" && body.role !== "admin") {
        throw new RequestError(400, "VALIDATION_ERROR", "Role harus free, premium, atau admin.");
      }
      if (user.role === "admin" && body.role !== "admin") {
        const rows = await users.list();
        const admins = rows.filter((row) => row.role === "admin" && row.status === "active");
        if (admins.length <= 1) throw new RequestError(409, "LAST_ADMIN", "Minimal harus ada satu admin aktif.");
      }
      patch.role = body.role;
      changes.role = { from: user.role, to: body.role };
    }

    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "disabled") throw new RequestError(400, "VALIDATION_ERROR", "Status harus active atau disabled.");
      patch.status = body.status;
      changes.status = { from: user.status, to: body.status };
    }

    if (body.quota !== undefined) {
      if (body.quota === "unlimited") {
        patch.quota_limit = null;
      } else {
        const value = Number(body.quota);
        if (!Number.isFinite(value) || value < 1 || value > 1_000_000) throw new RequestError(400, "VALIDATION_ERROR", "Kuota harus antara 1 dan 1.000.000, atau unlimited.");
        patch.quota_limit = Math.floor(value);
      }
      changes.quota_limit = { from: user.quota_limit, to: patch.quota_limit };
    }

    if (body.password !== undefined) {
      const password = validatePassword(body.password);
      patch.password_hash = await hashPassword(password);
      changes.password_reset = true;
    }

    if (Object.keys(patch).length === 0) throw new RequestError(400, "VALIDATION_ERROR", "Tidak ada perubahan yang dikirim.");

    const next = await users.update(user.id, patch);
    if (!next) throw new RequestError(404, "NOT_FOUND", "User tidak ditemukan.");

    // Disabling an account or resetting its password ends every existing session.
    if (patch.status === "disabled" || patch.password_hash) await sessions.destroyAllForUser(user.id);

    await recordAudit("user.admin_update", { user_id: user.id, username: user.username, changes, actor });
    return jsonResponse({ ok: true, user: publicUser(next), quota_presets: QUOTA_PRESETS });
  } catch (error) {
    if (error instanceof ValidationError) return jsonResponse({ ok: false, error: error.message, field: error.field }, 400);
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const { id } = await context.params;
    const user = await loadUser(id);

    const active = await apiKeys.listForUser(user.id);
    await sessions.destroyAllForUser(user.id);
    await users.remove(user.id);
    await recordAudit("user.admin_delete", { user_id: user.id, username: user.username, keys_removed: active.length, actor });

    return jsonResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
