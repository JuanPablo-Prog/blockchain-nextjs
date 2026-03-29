import { NextRequest, NextResponse } from 'next/server'
import { registeredNodes } from '@/lib/state'

export async function POST(req: NextRequest) {
  const { url, nombre } = await req.json()
  if (!url) {
    return NextResponse.json(
      { error: 'Se espera una URL' },
      { status: 400 }
    )
  }

  if (!registeredNodes.includes(url)) {
    registeredNodes.push(url)
    console.log(`Nodo registrado: ${nombre || 'anon'} -> ${url}`)
  }

  return NextResponse.json({
    message: 'Nodo registrado correctamente',
    nodes: registeredNodes,
  })
}