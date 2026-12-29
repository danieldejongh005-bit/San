import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, createHash, randomUUID } from "crypto";

const durations = [60, 50, 30, 30];

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key);
}

const hash = (s: string) =>
  createHash("sha256").update(s).digest("hex");

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supabase = db();
    const now = Date.now();

    if (body.action === "start") {
      const sessionId = randomUUID();
      const { error } = await supabase
        .from("egfs_sessions")
        .insert({ id: sessionId, step: 0 });

      if (error) throw error;

      return NextResponse.json({
        sessionId, step: 0, startedAt: 0
      });
    }

    if (body.action === "start-step") {
      const { data, error } = await supabase
        .from("egfs_sessions")
        .select("*").eq("id", body.sessionId).single();

      if (error || !data) throw new Error("Sesión no encontrada.");

      await supabase.from("egfs_sessions")
        .update({ started_at: new Date(now).toISOString() })
        .eq("id", body.sessionId);

      return NextResponse.json({
        sessionId: body.sessionId,
        step: data.step,
        startedAt: now
      });
    }

    if (body.action === "complete-step") {
      const { data, error } = await supabase
        .from("egfs_sessions")
        .select("*").eq("id", body.sessionId).single();

      if (error || !data || !data.started_at)
        throw new Error("Inicia primero el paso.");

      const elapsed =
        (now - new Date(data.started_at).getTime()) / 1000;

      if (elapsed < durations[data.step])
        throw new Error("Todavía debes esperar.");

      const next = data.step + 1;

      await supabase.from("egfs_sessions")
        .update({ step: next, started_at: null })
        .eq("id", body.sessionId);

      return NextResponse.json({
        sessionId: body.sessionId,
        step: next,
        startedAt: 0
      });
    }

    if (body.action === "generate") {
      const { data, error } = await supabase
        .from("egfs_sessions")
        .select("*").eq("id", body.sessionId).single();

      if (error || !data || data.step !== 4)
        throw new Error("Completa todos los pasos.");

      const key = "EGFS-" +
        randomBytes(18).toString("hex").toUpperCase();

      const expires = new Date(
        now + 24 * 60 * 60 * 1000
      ).toISOString();

      const { error: insertError } = await supabase
        .from("egfs_keys")
        .insert({
          key_hash: hash(key),
          expires_at: expires
        });

      if (insertError) throw insertError;

      return NextResponse.json({ key, expiresAt: expires });
    }

    if (body.action === "verify") {
      const { data, error } = await supabase
        .from("egfs_keys")
        .select("expires_at")
        .eq("key_hash", hash(body.key.trim()))
        .maybeSingle();

      if (error) throw error;

      return NextResponse.json({
        valid: !!data &&
          new Date(data.expires_at).getTime() > now
      });
    }

    throw new Error("Acción desconocida.");
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message }, { status: 400 }
    );
  }
}
