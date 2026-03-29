import crypto from 'crypto'

export function calculateHash(
  persona_id: string,
  institucion_id: string,
  programa_id: string,
  titulo_obtenido: string,
  fecha_inicio: string,
  fecha_fin: string,
  numero_cedula: string,
  titulo_tesis: string,
  menciones: string,
  hash_anterior: string,
  nonce: number
): string {
  const data = `${persona_id}${institucion_id}${programa_id}${titulo_obtenido}${fecha_inicio}${fecha_fin}${numero_cedula}${titulo_tesis}${menciones}${hash_anterior}${nonce}`
  return crypto.createHash('sha256').update(data).digest('hex')
}

export function mineBlock(
  data: any,
  previousHash: string,
  difficulty: string = '000'
): { hash: string; nonce: number } {
  let nonce = 0
  let hash = ''
  while (!hash.startsWith(difficulty)) {
    hash = calculateHash(
      data.persona_id,
      data.institucion_id,
      data.programa_id,
      data.titulo_obtenido,
      data.fecha_inicio,
      data.fecha_fin,
      data.numero_cedula || '',
      data.titulo_tesis || '',
      data.menciones || '',
      previousHash,
      nonce
    )
    nonce++
  }
  return { hash, nonce: nonce - 1 }
}

export function validateBlock(block: any, previousBlock: any | null): boolean {
  if (previousBlock && block.hash_anterior !== previousBlock.hash_actual) return false
  if (!previousBlock && block.hash_anterior !== '0') return false

  const recalc = calculateHash(
    block.persona_id,
    block.institucion_id,
    block.programa_id,
    block.titulo_obtenido,
    block.fecha_inicio,
    block.fecha_fin,
    block.numero_cedula || '',
    block.titulo_tesis || '',
    block.menciones || '',
    block.hash_anterior,
    block.nonce
  )
  if (recalc !== block.hash_actual) return false
  if (!block.hash_actual.startsWith('000')) return false

  return true
}

export async function isChainValid(chain: any[]): Promise<boolean> {
  for (let i = 0; i < chain.length; i++) {
    const prev = i === 0 ? null : chain[i - 1]
    if (!validateBlock(chain[i], prev)) return false
  }
  return true
}