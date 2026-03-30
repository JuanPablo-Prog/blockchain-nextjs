import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { registeredNodes } from '@/lib/state'
import { mineBlock } from '@/lib/blockchain'

async function propagateBlock(block: any) {
  for (const node of registeredNodes) {
    try {
      const cleanUrl = node.replace(/\/$/, '');
      await fetch(`${cleanUrl}/blocks/receive`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true' 
        },
        body: JSON.stringify({ bloque: block }),
      })
      console.log(`[PROPAGACIÓN] Bloque enviado a: ${cleanUrl}`);
    } catch (error) {
      console.error(`[PROPAGACIÓN] Falló el envío a ${node}:`, (error as any).message);
    }
  }
}

async function handleMining() {
  try {
    // 1. BUSCAR TRANSACCIÓN EN LA BASE DE DATOS (No en la RAM)
    const { data: pendingTx, error: txError } = await supabase
      .from('black_pending_transactions')
      .select('*')
      .order('creado_en', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (txError) throw new Error(`Error buscando pendientes: ${txError.message}`);

    let tx;
    let isRealTransaction = false;

    if (pendingTx) {
      // Usamos la transacción que guardamos con el POST exitoso
      tx = { 
        persona_id: pendingTx.persona_id,
        institucion_id: pendingTx.institucion_id,
        programa_id: pendingTx.programa_id,
        titulo_obtenido: pendingTx.titulo_obtenido,
        fecha_inicio: pendingTx.fecha_inicio,
        fecha_fin: pendingTx.fecha_fin
      };
      isRealTransaction = true;
      console.log(`[ÉXITO] Minando desde DB: "${tx.titulo_obtenido}"`);
    } else {
      // Bloque de mantenimiento con UUIDs válidos (Ceros en formato UUID)
      tx = {
          persona_id: "00000000-0000-0000-0000-000000000000",
          institucion_id: "00000000-0000-0000-0000-000000000000",
          programa_id: "00000000-0000-0000-0000-000000000000",
          titulo_obtenido: "Bloque de Mantenimiento",
          fecha_inicio: new Date().toISOString().split('T')[0],
          fecha_fin: new Date().toISOString().split('T')[0]
      };
      console.log("[AVISO] No hay pendientes en DB. Usando bloque de mantenimiento.");
    }

    // 2. Obtener el último bloque para encadenar
    const { data: lastBlock } = await supabase
      .from('grados')
      .select('*')
      .order('indice', { ascending: false })
      .limit(1)
      .maybeSingle();

    const previousHash = lastBlock ? lastBlock.hash_actual : '0';
    const nextIndex = lastBlock ? (Number(lastBlock.indice) + 1) : 1;

    // 3. Preparar y Minar
    const blockData = {
      ...tx,
      indice: nextIndex,
      hash_anterior: previousHash,
      firmado_por: `Juan NODO 3`, 
    };

    console.log(`[MINANDO] Bloque #${nextIndex}...`);
    const { hash, nonce } = mineBlock(blockData, previousHash);

    const newBlock = {
      ...blockData,
      hash_actual: hash,
      nonce: nonce,
      creado_en: new Date().toISOString(),
    };

    // 4. Guardar en la tabla oficial de 'grados'
    const { error: insertError } = await supabase.from('grados').insert([newBlock]);
    if (insertError) throw new Error(`Error al insertar bloque: ${insertError.message}`);

    // 5. SI MINAMOS UNA REAL, BORRARLA DE LA TABLA DE PENDIENTES
    if (isRealTransaction && pendingTx) {
      await supabase.from('black_pending_transactions').delete().eq('id', pendingTx.id);
      console.log("[LIMPIEZA] Transacción eliminada de pendientes en DB.");
    }

    // 6. Propagar
    propagateBlock(newBlock).catch(console.error);

    return newBlock;
  } catch (err: any) {
    console.error("[MINADO ERROR]:", err.message);
    throw err;
  }
}

export async function POST() {
  try {
    const block = await handleMining();
    return NextResponse.json({ message: 'Bloque minado exitosamente', bloque: block });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const block = await handleMining();
    return NextResponse.json({ message: 'Bloque minado vía GET', bloque: block });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}