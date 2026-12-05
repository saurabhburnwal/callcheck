import { NextResponse } from 'next/server';
import { getGeminiAnalyzer } from '@/lib/gemini';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({ status: 'ok', ai: getGeminiAnalyzer() !== null });
}
