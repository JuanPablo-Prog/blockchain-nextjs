import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { pendingTransactions } from '@/lib/state'
import { validateBlock } from '@/lib/blockchain'

export async function POST(req: NextRequest) {
  const { bloque: block } = await req.json()

  if (!block) {
    return NextResponse.json({ error: 'Se espera un bloque' }, { status: 400 })
  }

  const { data: lastLocal, error: lastError } = await supabase
    .from('grados')
    .select('*')
    .order('creado_en', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (lastError && lastError.code !== 'PGRST116') {
    return NextResponse.json({ error: lastError.message }, { status: 500 })
  }

  if (!validateBlock(block, lastLocal)) {
    return NextResponse.json({ error: 'Bloque inválido' }, { status: 400 })
  }

  const { error: insertError } = await supabase.from('grados').insert(block)
  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // Eliminar la transacción pendiente si existe
  const index = pendingTransactions.findIndex(
    (tx) =>
      tx.persona_id === block.persona_id &&
      tx.institucion_id === block.institucion_id &&
      tx.programa_id === block.programa_id &&
      tx.titulo_obtenido === block.titulo_obtenido &&
      tx.fecha_inicio === block.fecha_inicio &&
      tx.fecha_fin === block.fecha_fin
  )
  if (index !== -1) {
    pendingTransactions.splice(index, 1)
  }

  return NextResponse.json({ message: 'Bloque aceptado' })
}