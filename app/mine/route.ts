import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { pendingTransactions, registeredNodes } from '@/lib/state'
import { mineBlock } from '@/lib/blockchain'

async function propagateBlock(block: any) {
  for (const node of registeredNodes) {
    try {
      // Usamos fetch con timeout para no bloquear el hilo si un nodo está caído
      await fetch(`${node}/blocks/receive`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true' 
        },
        body: JSON.stringify({ bloque: block }),
      })
      console.log(`Bloque propagado a: ${node}`)
    } catch (error) {
      console.error(`Error propagando bloque a ${node}:`, error)
    }
  }
}

export async function POST() {
  try {
    // 1. Verificar si hay transacciones pendientes
    if (pendingTransactions.length === 0) {
      return NextResponse.json(
        { error: 'No hay transacciones pendientes para minar' },
        { status: 400 }
      )
    }

    // 2. Obtener la última transacción (FIFO)
    const tx = pendingTransactions[0]

    // 3. Obtener el último bloque de Supabase para vincular la cadena
    const { data: lastBlock, error: lastError } = await supabase
      .from('grados')
      .select('*')
      .order('indice', { ascending: false }) // Ordenar por índice para obtener el más reciente
      .limit(1)
      .maybeSingle()

    if (lastError && lastError.code !== 'PGRST116') {
      return NextResponse.json({ error: lastError.message }, { status: 500 })
    }

    // 4. Definir valores para el nuevo bloque
    const previousHash = lastBlock ? lastBlock.hash_actual : '0'
    const nextIndex = lastBlock ? (Number(lastBlock.indice) + 1) : 1

    // 5. Preparar datos para el minado (Proof of Work)
    const blockData = {
      ...tx,
      indice: nextIndex,
      hash_anterior: previousHash,
      firmado_por: `Nodo_Next_${process.env.NODE_NAME || 'default'}`,
    }

    // Ejecutar el algoritmo de minado (SHA256 con dificultad)
    const { hash, nonce } = mineBlock(blockData, previousHash)

    // 6. Crear el objeto final del bloque
    const newBlock = {
      ...blockData,
      hash_actual: hash,
      nonce: nonce,
      creado_en: new Date().toISOString(),
    }

    // 7. Persistencia: Guardar en Supabase
    const { error: insertError } = await supabase
      .from('grados')
      .insert([newBlock])
    
    if (insertError) {
      console.error("Error al insertar en Supabase:", insertError.message)
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    // 8. Limpiar la transacción minada de la lista de pendientes
    pendingTransactions.shift()

    // 9. Propagación: Avisar a los demás nodos de la red
    // No usamos 'await' aquí para responder rápido al cliente mientras se propaga en segundo plano
    propagateBlock(newBlock).catch(console.error)

    return NextResponse.json({
      message: 'Bloque minado exitosamente',
      bloque: newBlock,
    })

  } catch (err: any) {
    return NextResponse.json({ error: 'Error interno del servidor', details: err.message }, { status: 500 })
  }
}