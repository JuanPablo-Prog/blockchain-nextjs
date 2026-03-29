import { NextResponse } from 'next/server'
import { pendingTransactions } from '@/lib/state'

export async function GET() {
  return NextResponse.json({ pending: pendingTransactions })
}