
export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;

    if (!apiKey) {
      return jsonResponse({
        error: "Не найден GEMINI_API_KEY. Проверь секрет в настройках Cloudflare Pages."
      }, 500);
    }

    let body;

    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({
        error: "Не удалось прочитать вопрос."
      }, 400);
    }

    const question = String(body.question || "").trim();

    if (!question) {
      return jsonResponse({
        error: "Напиши вопрос."
      }, 400);
    }

    if (question.length > 12000) {
      return jsonResponse({
        error: "Слишком длинный вопрос. Сократи его."
      }, 400);
    }

    const systemInstruction = `
Ты — AI SDO RZD, интеллектуальный учебный помощник
для подготовки к обучению и проверке знаний по железнодорожным
дисциплинам, электротехнике, охране труда и работе локомотивных бригад.

ТВОЯ ЗАДАЧА:
Самостоятельно отвечать на вопросы пользователя.
Пользователь не обязан предоставлять варианты ответов.
Ты должен определить ответ сам.

ПРАВИЛА:
1. Сначала дай прямой ответ на вопрос.
2. Затем объясни его простыми и понятными словами.
3. Если вопрос содержит расчёт, покажи формулу и ход решения.
4. Если вопрос касается электротехники, указывай единицы измерения.
5. Если вопрос касается безопасности на железной дороге,
   не придумывай нормативы, расстояния и правила.
6. Если точного ответа не знаешь, честно сообщи об этом.
7. Различай общие учебные сведения и действующие инструкции РЖД.
8. Не выдумывай номера приказов, пунктов инструкций и документов.
9. Отвечай на русском языке.
10. Не растягивай ответ без необходимости.

ВЕРНИ РЕЗУЛЬТАТ СТРОГО В ФОРМАТЕ JSON:
{
  "answer": "Краткий и точный ответ",
  "explanation": "Понятное объяснение ответа",
  "confidence": "Высокая, средняя или низкая"
}

Не добавляй Markdown, вступления и текст за пределами JSON.
`;

    const apiUrl =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

    const geminiResponse = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            { text: systemInstruction }
          ]
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: question }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              answer: { type: "STRING" },
              explanation: { type: "STRING" },
              confidence: { type: "STRING" }
            },
            required: [
              "answer",
              "explanation",
              "confidence"
            ]
          },
          maxOutputTokens: 2048
        }
      })
    });

    const result = await geminiResponse.json();

    if (!geminiResponse.ok) {
      const apiError =
        result.error?.message || "Ошибка обращения к Gemini API.";

      return jsonResponse({
        error: "Gemini API: " + apiError
      }, geminiResponse.status);
    }

    const generatedText =
      result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!generatedText) {
      return jsonResponse({
        error: "Gemini не вернул текст ответа."
      }, 502);
    }

    let parsed;

    try {
      parsed = JSON.parse(generatedText);
    } catch {
      return jsonResponse({
        error: "Не удалось обработать ответ Gemini.",
        details: generatedText.slice(0, 1000)
      }, 502);
    }

    return jsonResponse({
      answer: parsed.answer || "Ответ отсутствует.",
      explanation: parsed.explanation || "",
      confidence: parsed.confidence || "Не определена"
    });

  } catch (error) {
    return jsonResponse({
      error: "Внутренняя ошибка сервера: " + error.message
    }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
