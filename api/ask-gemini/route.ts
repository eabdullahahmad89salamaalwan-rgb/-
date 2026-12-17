import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const prompt = body?.prompt || body?.message || '';

    if (!prompt) {
      return NextResponse.json(
        { error: 'مفيش رسالة أو أمر اتبعت.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'مفتاح GEMINI_API_KEY مش متظبط في إعدادات الاستضافة.' },
        { status: 500 }
      );
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data?.error?.message || 'حصلت مشكلة في التواصل مع Gemini.' },
        { status: response.status }
      );
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'مفيش رد رجع من النموذج.';

    return NextResponse.json({ reply, text: reply });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'حصل خطأ غير متوقع في السيرفر.' },
      { status: 500 }
    );
  }
}
