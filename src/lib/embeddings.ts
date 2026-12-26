const GEMINI_EMBEDDING_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent";
export const EMBEDDING_DIMENSIONS = 768;

export function buildLinkEmbeddingText(input: {
  alias: string;
  title: string;
  description?: string;
  tags?: string[];
}): string {
  const parts = [
    `Alias: ${input.alias}`,
    `Title: ${input.title}`,
  ];
  if (input.tags && input.tags.length > 0) {
    parts.push(`Tags: ${input.tags.join(", ")}`);
  }
  if (input.description && input.description.trim().length > 0) {
    parts.push(`Description: ${input.description.trim()}`);
  }
  return parts.join("\n");
}

function normalizeVector(values: number[]): number[] {
  let sumSquares = 0;
  for (const v of values) sumSquares += v * v;
  const norm = Math.sqrt(sumSquares);
  if (norm === 0) return values;
  return values.map((v) => v / norm);
}

export async function generateEmbedding(
  text: string
): Promise<number[] | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const trimmed = text.trim();
  if (!trimmed) return null;

  try {
    const response = await fetch(GEMINI_EMBEDDING_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        content: { parts: [{ text: trimmed }] },
        output_dimensionality: EMBEDDING_DIMENSIONS,
      }),
    });

    if (!response.ok) {
      console.error("Gemini embedding API error:", response.status);
      return null;
    }

    const data = (await response.json()) as {
      embedding?: { values?: number[] };
    };
    const values = data.embedding?.values;
    if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
      return null;
    }

    return normalizeVector(values);
  } catch (error) {
    console.error("Failed to call Gemini embedding API:", error);
    return null;
  }
}
