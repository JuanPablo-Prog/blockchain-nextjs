import { NextRequest, NextResponse } from 'next/server'
import { registeredNodes } from '@/lib/state'
import { supabase } from '@/lib/supabase'

// Función auxiliar para obtener la cadena de otros nodos
async function fetchChain(nodeUrl: string) {
  const cleanUrl = nodeUrl.replace(/\/chain$/, '').replace(/\/$/, '');
  try {
    const response = await fetch(`${cleanUrl}/chain`, {
      headers: {
        'ngrok-skip-browser-warning': '1',
        'X-Tunnel-Skip-Anti-Phishing-Page': 'true',
        'Accept': 'application/json'
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000) // Timeout de 5 segundos
    });
    if (!response.ok) return null;
    const data = await response.json();
    // Manejo de diferentes formatos de respuesta
    return data.cadena || (Array.isArray(data) ? data : null);
  } catch (error) {
    console.error(`[RESOLVE] Error consultando nodo ${cleanUrl}:`, error);
    return null;
  }
}

// Función básica de validación (puedes expandirla si tienes isChainValid en lib)
async function isChainValid(chain: any[]): Promise<boolean> {
  if (chain.length === 0) return true;
  for (let i = 1; i < chain.length; i++) {
    if (chain[i].hash_anterior !== chain[i - 1].hash_actual) return false;
    if (!chain[i].hash_actual.startsWith('000')) return false;
  }
  return true;
}

export async function GET() {
  console.log("--------------------------------------------------");
  console.log("[RESOLVE] Iniciando proceso de consenso...");

  // 1. Obtener cadena local
  const { data: localChain, error: localError } = await supabase
    .from('grados')
    .select('*')
    .order('creado_en', { ascending: true });

  if (localError) return NextResponse.json({ error: localError.message }, { status: 500 });

  // 2. Consultar otros nodos en paralelo
  const chainsResults = await Promise.all(registeredNodes.map(fetchChain));
  
  // 3. Filtrar y Validar cadenas externas
  const validChains: any[][] = [];
  for (const chain of chainsResults) {
    if (chain && chain.length > 0 && await isChainValid(chain)) {
      validChains.push(chain);
    }
  }

  // Validar si nuestra cadena local es válida
  const localValid = await isChainValid(localChain || []);
  if (localValid && localChain) validChains.push(localChain);

  if (validChains.length === 0) {
    return NextResponse.json({ error: 'No hay cadenas válidas en la red' }, { status: 500 });
  }

  // 4. Encontrar la cadena más larga (Consenso de Nakamoto)
  const longestChain = validChains.reduce((longest, chain) => 
    chain.length > longest.length ? chain : longest
  );

  // 5. ¿Necesitamos reemplazar?
  // Si mi cadena es válida y es igual o más larga, me quedo con la mía
  if (localValid && localChain && localChain.length >= longestChain.length) {
    return NextResponse.json({
      message: 'Sincronizado: La cadena local es la autoridad.',
      longitud: localChain.length
    });
  }

  // 6. REEMPLAZO DE CADENA
  try {
    console.log(`[RESOLVE] Reemplazando cadena local (${localChain?.length || 0}) por la más larga (${longestChain.length})`);

    // ELIMINAR TODO DE LA TABLA LOCAL
    // Usamos un filtro que siempre se cumpla (como que el nonce sea >= 0)
    await supabase.from('grados').delete().gte('nonce', 0); 

    // INSERTAR NUEVA CADENA
    // Extraemos id y creado_en para que Supabase los genere nuevos y no choque
    const bloquesParaInsertar = longestChain.map(block => {
      const { id, creado_en, ...rest } = block; 
      return {
        ...rest,
        // Aseguramos mapeo correcto de campos si vienen de otros nodos
        hash_actual: block.hash_actual || block.hash,
        hash_anterior: block.hash_anterior || block.previous_hash
      };
    });

    const { error: insertError } = await supabase.from('grados').insert(bloquesParaInsertar);

    if (insertError) throw new Error(insertError.message);

    return NextResponse.json({
      message: 'Consenso logrado: Cadena reemplazada con éxito.',
      nueva_longitud: longestChain.length
    });

  } catch (err: any) {
    console.error("[RESOLVE] Error en sincronización:", err.message);
    return NextResponse.json({ error: 'Error en sincronización: ' + err.message }, { status: 500 });
  }
}