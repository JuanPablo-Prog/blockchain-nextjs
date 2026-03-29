import { NextRequest, NextResponse } from 'next/server'
import { pendingTransactions, registeredNodes } from '@/lib/state'

async function propagateTransaction(tx: any) {
  for (const node of registeredNodes) {
    try {
      await fetch(`${node}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tx),
      })
    } catch (error) {
      console.error(`Error propagando a ${node}:`, error)
    }
  }
}

export async function POST(req: NextRequest) {
  const tx = await req.json()

  const required = [
    'persona_id', 'institucion_id', 'programa_id', 'titulo_obtenido',
    'fecha_inicio', 'fecha_fin'
  ]
  for (const field of required) {
    if (!tx[field]) {
      return NextResponse.json(
        { error: `Falta el campo ${field}` },
        { status: 400 }
      )
    }
  }

  // Guardamos la transacción tal cual (con los campos opcionales)
  pendingTransactions.push(tx)
  propagateTransaction(tx).catch(console.error)

  return NextResponse.json({
    message: 'Transacción agregada a pendientes',
    transaction: tx,
  })
}