import { NextResponse } from 'next/server'
import { registeredNodes } from '@/lib/state'
import { supabase } from '@/lib/supabase'

export async function GET() {
  let nuevaCadenaRaw: any[] | null = null
  let maxLongitud = 0

  // 1. Obtener mi propia longitud actual
  const { data: misBloques } = await supabase.from('grados').select('*')
  maxLongitud = misBloques?.length || 0
  
  console.log("--------------------------------------------------");
  console.log(`[RESOLVE] Iniciando con LATENCIA ALTA. Mi longitud actual: ${maxLongitud}`);

  // 2. Consultar a los compañeros registrados
  for (const nodeUrl of registeredNodes) {
    if (!nodeUrl) continue;
    
    const cleanUrl = nodeUrl.replace(/\/chain$/, '').replace(/\/$/, '');

    try {
      console.log(`[RESOLVE] Intentando conectar a: ${cleanUrl}/chain...`);
      
      const response = await fetch(`${cleanUrl}/chain`, { 
        headers: { 
          'ngrok-skip-browser-warning': '1',
          'X-Tunnel-Skip-Anti-Phishing-Page': 'true',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        },
        cache: 'no-store'
      })
      
      console.log(`[RESOLVE] ¡Respuesta recibida! STATUS ${response.status}`);

      if (!response.ok) continue;

      const data = await response.json()
      
      // Manejo flexible: algunos mandan {cadena: []}, otros solo el array []
      const cadenaExterna = data.cadena || (Array.isArray(data) ? data : []);
      const longitudExterna = data.longitud || cadenaExterna.length;

      console.log(`[RESOLVE] Datos analizados de ${cleanUrl}: Longitud ${longitudExterna}`);

      // Lógica de Consenso: Si es más larga, la tomamos
      if (longitudExterna > maxLongitud) {
        console.log(`[RESOLVE] ¡CADENA MÁS LARGA ENCONTRADA! Marcada para sincronizar...`);
        maxLongitud = longitudExterna
        nuevaCadenaRaw = cadenaExterna
      }

    } catch (err: any) {
      console.error(`[RESOLVE] ERROR DE RED con ${cleanUrl}:`, err.message);
    }
  }

  // 3. Sincronizar si encontramos una cadena mejor
  if (nuevaCadenaRaw && nuevaCadenaRaw.length > 0) {
    try {
      console.log("[RESOLVE] Mapeando datos al formato de la tabla 'grados'...");
      
      const cadenaParaSupabase = nuevaCadenaRaw.map((bloque: any) => {
        // Buscamos los datos ya sea que vengan en 'data.transacciones' o directo en el bloque
        const d = (bloque.data && bloque.data.transacciones && bloque.data.transacciones[0]) 
                  ? bloque.data.transacciones[0] 
                  : bloque;
        
        return {
          persona_id: d.persona_id,
          institucion_id: d.institucion_id,
          programa_id: d.programa_id,
          fecha_inicio: d.fecha_inicio || null,
          fecha_fin: d.fecha_fin || null,
          titulo_obtenido: d.titulo_obtenido || 'Sin Título',
          numero_cedula: d.numero_cedula || null,
          titulo_tesis: d.titulo_tesis || null,
          menciones: d.menciones || null,
          hash_actual: bloque.hash_actual || bloque.hash,
          hash_anterior: bloque.hash_anterior || bloque.previous_hash || '0',
          nonce: parseInt(bloque.nonce) || 0,
          firmado_por: d.firmado_por || bloque.firmado_por || 'Nodo_Externo',
          creado_en: bloque.creado_en || new Date().toISOString()
        };
      });

      // Limpieza total antes de insertar la nueva verdad
      await supabase.from('grados').delete().neq('hash_actual', 'limpieza_total');
      
      const { error: insertError } = await supabase.from('grados').insert(cadenaParaSupabase);
      
      if (insertError) {
        console.error("[RESOLVE] Error al insertar en Supabase:", insertError.message);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      console.log("[RESOLVE] ¡SINCRONIZACIÓN EXITOSA!");
      return NextResponse.json({ 
        message: 'Sincronización exitosa', 
        longitud: cadenaParaSupabase.length 
      });

    } catch (err: any) {
      console.error("[RESOLVE] Error interno:", err.message);
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  return NextResponse.json({ 
    message: "La cadena local ya es la más larga y válida",
    longitud: maxLongitud 
  });
}