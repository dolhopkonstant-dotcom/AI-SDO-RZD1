
export async function onRequestPost({ request, env }) {
  try {
    if (!env.GEMINI_API_KEY) {
      return Response.json(
        { error: "Не настроен Gemini API Key" },
        { status: 500 }
      );
    }

    const { question, options } = await request.json();

    if (
      typeof question !== "string" ||
      !Array.isArray(options) ||
      options.length < 2 ||
      options.length > 10 ||
      options.some(x => typeof x !== "string")
    ) {
      return Response.json(
        { error: "Неверные данные вопроса" },
        { status: 400 }
      );
    }

    const prompt = `
Ты — помощник для подготовки к учебным тестам СДО РЖД.

Проанализируй вопрос и варианты ответов.
Не выдумывай факты.
Учитывай правила безопасности и технические нормы РЖД.
Если данных недостаточно или есть неоднозначность,
честно сообщи об этом.

Вопрос:
${question}

Варианты:
${options.map((x, i) => `${i + 1}. ${x}`).join("\n")}

Верни только JSON следующего вида:
{
 "answer": "Номер и текст предполагаемого ответа",
 "confidence": "Высокая / Средняя / Низкая",
 "explanation": "Объяснение ответа",
 "warning": "Предупреждение или уточнение, если необходимо"
}

Это учебная подсказка, а не подтверждение официального
ключа правильных ответов.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return Response.json(
        { error: data.error?.message || "Ошибка Gemini API" },
        { status: 502 }
      );
    }

    const output =
      data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!output) {
      throw new Error("Gemini не вернул ответ");
    }

    return Response.json(JSON.parse(output));

  } catch (e) {
    return Response.json(
      { error: e.message || "Внутренняя ошибка" },
      { status: 500 }
    );
  }
}
