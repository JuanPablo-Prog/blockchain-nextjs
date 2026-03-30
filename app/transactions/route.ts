import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { registeredNodes } from '@/lib/state'

async function propagateTransaction(tx: any) {
  for (const node of registeredNodes) {
    try {
      const cleanUrl = node.replace(/\/$/, '');
      await fetch(`${cleanUrl}/transactions`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true' 
        },
        body: JSON.stringify(tx),
      })
      console.log(`[PROPAGACIÓN TX] Enviada a: ${cleanUrl}`);
    } catch (error) {
      console.error(`[ERROR PROPAGACIÓN TX] Falló en ${node}:`, (error as any).message);
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const tx = await req.json()

    // 1. Validación de campos (Para que no te manden basura)
    const required = [
      'persona_id', 'institucion_id', 'programa_id', 'titulo_obtenido',
      'fecha_inicio', 'fecha_fin'
    ]
    for (const field of required) {
      if (!tx[field]) {
        return NextResponse.json({ error: `Falta el campo ${field}` }, { status: 400 })
      }
    }

    // 2. GUARDAR EN SUPABASE (La memoria que no se borra)
    const { error: dbError } = await supabase
      .from('black_pending_transactions')
      .insert([tx]);

    if (dbError) {
        console.error("[ERROR DB]:", dbError.message);
        return NextResponse.json({ error: "Error guardando en DB" }, { status: 500 });
    }

    // 3. Propagar a los demás (Opcional, pero bueno para la red)
    propagateTransaction(tx).catch(console.error)

    console.log(`[OK] Transacción guardada en DB: ${tx.titulo_obtenido}`);
    
    return NextResponse.json({
      message: 'Guardada en DB', // <--- AHORA SÍ VERÁS ESTE MENSAJE
      transaction: tx,
    })
  } catch (err: any) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
}

export async function GET() {
  // Ahora el GET lee la base de datos de verdad
  const { data, error } = await supabase
    .from('black_pending_transactions')
    .select('*');
    
  if (error) {
      console.error("[ERROR GET DB]:", error.message);
      return NextResponse.json([], { status: 500 });
  }
    
  return NextResponse.json(data || []);
}