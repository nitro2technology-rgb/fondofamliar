import { NextResponse } from "next/server";
import { avisarRecuerdos } from "@/lib/avisos-recuerdos";

// Crons de la tarde/noche (ver vercel.json): víspera 8 p. m. y día de reunión 7 p. m. (hora Colombia).
export async function GET(request: Request, { params }: { params: Promise<{ momento: string }> }) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { momento } = await params;
  if (momento !== "vispera" && momento !== "reunion") return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, enviados: await avisarRecuerdos(momento) });
}
