import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { question, tenantId } = (await request.json()) as {
    question?: string;
    tenantId?: string;
  };

  if (!question || !tenantId) {
    return NextResponse.json({ error: "Missing question or tenantId" }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    tenantId,
    answer: `Grounded tenant summary ready for: "${question}"`,
  });
}
