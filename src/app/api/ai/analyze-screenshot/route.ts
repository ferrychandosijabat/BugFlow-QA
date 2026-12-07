import { NextRequest, NextResponse } from 'next/server';
import type { Priority } from '@/types/bugflow';

interface AnalyzeRequestBody {
  imageBase64?: string;
  mimeType?: string;
  platform?: string;
  context?: string;
}

interface AiDraftResponse {
  actual_result: string;
  expected_result: string;
  priority: Priority;
  note?: string;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

const VALID_PRIORITIES = new Set<Priority>(['P1 - High', 'P2 - Medium', 'P3 - Low']);
const RETRYABLE_STATUSES = new Set([404, 429, 503]);

export async function GET() {
  return NextResponse.json({
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AnalyzeRequestBody;
    const apiKey =
      process.env.GEMINI_API_KEY?.trim() ||
      req.headers.get('x-gemini-api-key')?.trim() ||
      '';

    if (!apiKey) {
      return NextResponse.json(
        {
          code: 'MISSING_API_KEY',
          error:
            'Gemini API key belum dikonfigurasi. Isi GEMINI_API_KEY di .env.local atau masukkan API key Anda di pengaturan.',
        },
        { status: 400 }
      );
    }

    if (!body.imageBase64 || typeof body.imageBase64 !== 'string') {
      return NextResponse.json(
        { error: 'Gambar screenshot wajib dikirim untuk analisis AI.' },
        { status: 400 }
      );
    }

    const mimeType = body.mimeType || 'image/png';
    const platformHint = body.platform || 'Website';
    const userContext = typeof body.context === 'string' ? body.context.trim().slice(0, 300) : '';

    const prompt = [
      'Kamu adalah Senior QA Engineer yang membuat laporan bug ringkas dan presisi.',
      `Analisis screenshot UI berikut untuk platform "${platformHint}".`,
      userContext
        ? `Konteks tambahan dari QA: "${userContext}". Fokuskan analisis pada konteks ini agar cepat dan tepat.`
        : 'Identifikasi masalah visual, layout terpotong, error message, alignment, kontras, atau bug fungsional yang terlihat.',
      'Balas HANYA dengan JSON valid:',
      '{',
      '  "actual_result": "Kondisi bug yang tampak (Bahasa Indonesia, maks 2 kalimat)",',
      '  "expected_result": "Kondisi yang seharusnya (Bahasa Indonesia, maks 2 kalimat)",',
      '  "priority": "P1 - High | P2 - Medium | P3 - Low",',
      '  "note": "Catatan teknis singkat untuk dev (opsional, maks 1 kalimat)"',
      '}',
    ].join('\n');

    const modelCandidates = Array.from(
      new Set(
        [
          process.env.GEMINI_MODEL?.trim(),
          'gemini-2.5-flash-lite',
          'gemini-2.5-flash',
          'gemini-flash-latest',
        ].filter((m): m is string => Boolean(m))
      )
    );

    const requestBody = JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: body.imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 350,
        responseMimeType: 'application/json',
      },
    });

    let geminiJson: GeminiGenerateContentResponse | null = null;
    let usedModel = modelCandidates[0];
    let lastStatus = 502;
    let lastErrorText = '';

    for (const model of modelCandidates) {
      if (req.signal.aborted) {
        return NextResponse.json({ error: 'Analisis dibatalkan.' }, { status: 499 });
      }
      usedModel = model;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: requestBody,
        signal: req.signal,
      });

      if (res.ok) {
        geminiJson = (await res.json()) as GeminiGenerateContentResponse;
        break;
      }

      lastStatus = res.status;
      lastErrorText = await res.text();
      if (!RETRYABLE_STATUSES.has(res.status)) {
        break;
      }
    }

    if (!geminiJson) {
      return NextResponse.json(
        {
          error: `Gagal memanggil Gemini API (${lastStatus}): ${lastErrorText.slice(0, 220)}`,
        },
        { status: 502 }
      );
    }

    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { error: 'Gemini tidak mengembalikan hasil analisis.' },
        { status: 502 }
      );
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned) as Partial<AiDraftResponse>;

    const priority: Priority =
      parsed.priority && VALID_PRIORITIES.has(parsed.priority)
        ? parsed.priority
        : 'P2 - Medium';

    return NextResponse.json({
      actual_result:
        typeof parsed.actual_result === 'string' && parsed.actual_result.trim()
          ? parsed.actual_result.trim()
          : 'Terdeteksi anomali tampilan pada area antarmuka yang dilampirkan.',
      expected_result:
        typeof parsed.expected_result === 'string' && parsed.expected_result.trim()
          ? parsed.expected_result.trim()
          : 'Elemen antarmuka tampil rapi, terbaca jelas, dan berfungsi sesuai desain.',
      priority,
      note: typeof parsed.note === 'string' ? parsed.note.trim() : '',
      model: usedModel,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
