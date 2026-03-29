import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function GET() {
  const { data, error } = await supabase
    .from('grados')
    .select('*')
    .order('creado_en', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Mapeamos los datos para asegurar que las llaves sean exactamente las que el grupo espera
  const cadenaFormateada = data.map((bloque) => ({
    id: bloque.id,
    persona_id: bloque.persona_id,
    institucion_id: bloque.institucion_id,
    programa_id: bloque.programa_id,
    fecha_inicio: bloque.fecha_inicio,
    fecha_fin: bloque.fecha_fin,
    titulo_obtenido: bloque.titulo_obtenido,
    numero_cedula: bloque.numero_cedula,
    titulo_tesis: bloque.titulo_tesis,
    menciones: bloque.menciones,
    hash_actual: bloque.hash_actual,
    hash_anterior: bloque.hash_anterior,
    nonce: bloque.nonce,
    firmado_por: bloque.firmado_por,
    creado_en: bloque.creado_en
  }))

  return NextResponse.json(
    { 
      longitud: cadenaFormateada.length, 
      cadena: cadenaFormateada 
    },
    {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET',
        'Access-Control-Allow-Headers': 'Content-Type, ngrok-skip-browser-warning'
      }
    }
  )
}