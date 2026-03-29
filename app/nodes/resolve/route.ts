import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { registeredNodes } from '@/lib/state'
import { isChainValid } from '@/lib/blockchain'

async function fetchChain(nodeUrl: string): Promise<any[] | null> {
  try {
    const res = await fetch(`${nodeUrl}/chain`)
    const data = await res.json()
    return data.cadena || null
  } catch {
    return null
  }
}

export async function GET() {
  const { data: localChain, error: localError } = await supabase
    .from('grados')
    .select('*')
    .order('creado_en', { ascending: true })

  if (localError) {
    return NextResponse.json({ error: localError.message }, { status: 500 })
  }

  const chainsPromises = registeredNodes.map(fetchChain)
  const chainsResults = await Promise.all(chainsPromises)
  const validChains = (await Promise.all(
    chainsResults.map(async (chain) => (chain && (await isChainValid(chain)) ? chain : null))
  )).filter((c) => c !== null) as any[][]

  const localValid = await isChainValid(localChain)
  if (localValid) {
    validChains.push(localChain)
  }

  if (validChains.length === 0) {
    return NextResponse.json({ error: 'No se encontró ninguna cadena válida' }, { status: 500 })
  }

  const longestChain = validChains.reduce((longest, chain) =>
    chain.length > longest.length ? chain : longest
  )

  if (localValid && longestChain.length === localChain.length) {
    return NextResponse.json({
      message: 'La cadena local ya es la más larga y válida',
      cadena: localChain,
    })
  }

  const { error: deleteError } = await supabase.from('grados').delete().neq('id', '')
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 })
  }

  for (const block of longestChain) {
    const { error: insertError } = await supabase.from('grados').insert(block)
    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }
  }

  return NextResponse.json({
    message: 'Cadena reemplazada por la más larga',
    nuevaCadena: longestChain,
  })
}