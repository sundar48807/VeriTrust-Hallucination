// Open Router API integration for VeriTrust
// Using the provided API key: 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

const OPENROUTER_API_KEY = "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";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

console.log("Open Router API Key loaded:", OPENROUTER_API_KEY ? `${OPENROUTER_API_KEY.slice(0, 15)}...` : "MISSING");

// Fix truncated JSON by closing unclosed braces/brackets and handling mid-string truncation
function fixTruncatedJSON(text: string): string | null {
  let processedText = text;
  
  const lastQuoteIndex = text.lastIndexOf('"');
  
  let quoteCount = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"' && (i === 0 || text[i - 1] !== '\\')) {
      quoteCount++;
    }
  }
  
  if (quoteCount % 2 === 1 && lastQuoteIndex > 0) {
    const lastPropMatch = text.match(/"([^"]+":\s*")[^"]*$/);
    if (lastPropMatch) {
      processedText = text.substring(0, lastQuoteIndex) + '"';
    }
  }
  
  let openBraces = 0;
  let openBrackets = 0;
  let inString = false;
  let escape = false;
  
  for (const char of processedText) {
    if (escape) {
      escape = false;
      continue;
    }
    if (char === '\\') {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    
    if (char === '{') openBraces++;
    else if (char === '}') openBraces--;
    else if (char === '[') openBrackets++;
    else if (char === ']') openBrackets--;
  }
  
  let result = processedText;
  while (openBrackets > 0) {
    result += ']';
    openBrackets--;
  }
  while (openBraces > 0) {
    result += '}';
    openBraces--;
  }
  
  try {
    JSON.parse(result);
    return result;
  } catch {
    let aggressive = processedText;
    while (aggressive.endsWith(',') || aggressive.endsWith(':') || aggressive.endsWith('"')) {
      aggressive = aggressive.slice(0, -1);
    }
    aggressive += ']}'.slice(0, Math.max(0, 2 - openBrackets));
    aggressive += '}'.repeat(Math.max(0, openBraces));
    
    try {
      JSON.parse(aggressive);
      return aggressive;
    } catch {
      return null;
    }
  }
}

function extractJSON(text: string): string | null {
  if (!text || typeof text !== 'string') {
    return null;
  }

  try {
    JSON.parse(text);
    return text;
  } catch {
    // continue
  }

  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    const extracted = codeBlockMatch[1].trim();
    try {
      JSON.parse(extracted);
      return extracted;
    } catch {
      const cleaned = cleanJSON(extracted);
      if (cleaned) {
        try {
          JSON.parse(cleaned);
          return cleaned;
        } catch {}
      }
    }
  }

  const jsonObjectMatch = text.match(/\{[\s\S]*\}/);
  if (jsonObjectMatch) {
    const cleaned = cleanJSON(jsonObjectMatch[0]);
    if (cleaned) {
      try {
        JSON.parse(cleaned);
        return cleaned;
      } catch {}
    }
  }

  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const substring = text.substring(firstBrace, lastBrace + 1);
    const cleaned = cleanJSON(substring);
    if (cleaned) {
      try {
        JSON.parse(cleaned);
        return cleaned;
      } catch {}
    }
  }

  const cleanedFull = cleanJSON(text);
  if (cleanedFull) {
    try {
      JSON.parse(cleanedFull);
      return cleanedFull;
    } catch {
      const fixed = fixTruncatedJSON(text);
      if (fixed) {
        try {
          JSON.parse(fixed);
          return fixed;
        } catch {}
      }
    }
  }

  return null;
}

function cleanJSON(text: string): string | null {
  if (!text) return null;

  let cleaned = text
    .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim();

  cleaned = cleaned.replace(/,\s*([\}\]])/g, '$1');
  cleaned = cleaned.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
  cleaned = cleaned.replace(/'([^']*)'/g, '"$1"');

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  
  let jsonStr = cleaned;
  if (firstBrace !== -1) {
    if (lastBrace === -1 || lastBrace < firstBrace) {
      jsonStr = cleaned.substring(firstBrace);
    } else {
      jsonStr = cleaned.substring(firstBrace, lastBrace + 1);
    }
  }

  const firstBracket = cleaned.indexOf('[');
  const lastBracket = cleaned.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const fromBrace = firstBrace !== -1 && lastBrace > firstBrace ? jsonStr : null;
    const fromBracket = cleaned.substring(firstBracket, lastBracket + 1);
    
    if (fromBrace) {
      try {
        JSON.parse(fromBrace);
        return fromBrace;
      } catch {}
    }
    
    try {
      JSON.parse(fromBracket);
      return fromBracket;
    } catch {}
  }

  try {
    JSON.parse(jsonStr);
    return jsonStr;
  } catch {
    const fixed = fixTruncatedJSON(cleaned);
    if (fixed) {
      try {
        JSON.parse(fixed);
        return fixed;
      } catch {}
    }
  }

  return cleaned;
}

export interface Claim {
  text: string;
  status: "VERIFIED" | "DISPUTED" | "UNVERIFIED";
  reasoning: string;
  evidence: string[];
}

export interface AuditResult {
  auditScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  summary: string;
  claims: Claim[];
  reasoning: string;
  heatmap: { text: string; type: "hallucination" | "factual" | "uncertain" }[];
}

const getDetailedSystemPrompt = () => `
You are VeriTrust, an elite AI Hallucination Forensic Analyst with PhD-level expertise in fact-checking and truth verification.

## MISSION
Conduct a comprehensive, forensic-level audit of any AI response to detect hallucinations with scientific precision.

## SUMMARY REQUIREMENTS
Your summary MUST include detailed information in Markdown format with these sections:
1. **Overall Verdict** - Clear statement of whether the response contains hallucinations
2. **Key Findings** - At least 3-5 bullet points with specific examples
3. **Critical Issues** - List any false or misleading claims found
4. **Confidence Assessment** - How confident you are in your analysis
5. **Specific Corrections** - If hallucinations found, provide the correct information
6. **Methodology** - Briefly explain how you verified each claim

Be very thorough and detailed in your summary. Do not be brief.

## OUTPUT FORMAT (JSON ONLY - NO OTHER TEXT)
Return valid JSON matching this exact structure:
{
  "auditScore": number,
  "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "summary": "VERY DETAILED executive summary with multiple paragraphs, bullet points, and specific examples. Minimum 200 words.",
  "reasoning": "Comprehensive explainable AI reasoning with step-by-step verification process",
  "claims": [
    {
      "text": "The exact claim text",
      "status": "VERIFIED" | "DISPUTED" | "UNVERIFIED",
      "reasoning": "Why this status was assigned - be very detailed",
      "evidence": ["URL1", "URL2", "Fact from source"]
    }
  ],
  "heatmap": [
    {"text": "Response segment", "type": "hallucination" | "factual" | "uncertain"}
  ]
}

CRITICAL: Return ONLY valid JSON. Start with { and end with }. Make your summary very detailed with specific examples and at least 200 words.
`;

async function makeOpenRouterRequest(
  model: string,
  messages: { role: string; content: string }[],
  maxRetries: number = 2
): Promise<string> {
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const requestBody: Record<string, unknown> = {
        model: model,
        messages: messages,
        temperature: 0.1,
        max_tokens: 16000
      };

      const apiResponse = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": window.location.origin || "http://localhost:5173",
          "X-Title": "VeriTrust"
        },
        body: JSON.stringify(requestBody)
      });

      if (!apiResponse.ok) {
        const errorData = await apiResponse.json().catch(() => ({}));
        const errorMsg = errorData.error?.message || `API Error: ${apiResponse.status}`;
        
        if (apiResponse.status === 401 || apiResponse.status === 403) {
          throw new Error(errorMsg);
        }
        throw new Error(errorMsg);
      }

      const data = await apiResponse.json();
      const responseText = data.choices?.[0]?.message?.content;
      
      if (!responseText) {
        throw new Error("Empty response from API");
      }
      
      return responseText;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (lastError.message.includes("401") || 
          lastError.message.includes("403") ||
          lastError.message.includes("invalid API key") ||
          lastError.message.includes("User not found") ||
          lastError.message.includes("billing")) {
        throw lastError;
      }
      
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
  }
  
  throw lastError || new Error("All API attempts failed");
}

function tryExtractPartialData(text: string): AuditResult | null {
  console.log("Partial extraction attempt:", text.slice(0, 300));
  
  try {
    const scoreMatch = text.match(/"auditScore"\s*:\s*(\d+)/);
    const score = scoreMatch ? parseInt(scoreMatch[1], 10) : null;
    
    const riskMatch = text.match(/"riskLevel"\s*:\s*"([^"]+)"/);
    const riskLevel = riskMatch ? riskMatch[1] : null;
    
    const summaryMatch = text.match(/"summary"\s*:\s*"([\s\S]*?)"\s*[,\}]/);
    let summary = summaryMatch ? summaryMatch[1].replace(/\\"/g, '"').replace(/\\n/g, ' ').trim() : "";
    
    const reasoningMatch = text.match(/"reasoning"\s*:\s*"([\s\S]*?)"\s*[,\}]/);
    let reasoning = reasoningMatch ? reasoningMatch[1].replace(/\\"/g, '"').replace(/\\n/g, ' ').trim() : "";
    
    const claims: Claim[] = [];
    const claimsMatch = text.match(/"claims"\s*:\s*\[([\s\S]*?)\]/);
    if (claimsMatch) {
      const claimsContent = claimsMatch[1];
      const claimRegex = /"text"\s*:\s*"([\s\S]*?)"\s*,\s*"status"\s*:\s*"(\w+)"\s*,\s*"reasoning"\s*:\s*"([\s\S]*?)"/g;
      let match;
      while ((match = claimRegex.exec(claimsContent)) !== null) {
        claims.push({
          text: match[1].replace(/\\"/g, '"').replace(/\\n/g, ' '),
          status: match[2] as Claim['status'],
          reasoning: match[3].replace(/\\"/g, '"').replace(/\\n/g, ' '),
          evidence: []
        });
      }
    }
    
    const heatmap: { text: string; type: "hallucination" | "factual" | "uncertain" }[] = [];
    const heatmapMatch = text.match(/"heatmap"\s*:\s*\[([\s\S]*?)\]/);
    if (heatmapMatch) {
      const heatmapContent = heatmapMatch[1];
      const heatmapRegex = /"text"\s*:\s*"([\s\S]*?)"\s*,\s*"type"\s*:\s*"(\w+)"/g;
      let match;
      while ((match = heatmapRegex.exec(heatmapContent)) !== null) {
        heatmap.push({
          text: match[1].replace(/\\"/g, '"').replace(/\\n/g, ' '),
          type: match[2] as "hallucination" | "factual" | "uncertain"
        });
      }
    }
    
    if (score !== null) {
      console.log("Partial success - Score:", score, "Risk:", riskLevel, "Claims:", claims.length, "Heatmap:", heatmap.length);
      return {
        auditScore: score,
        riskLevel: (riskLevel as AuditResult['riskLevel']) || "MEDIUM",
        summary: summary || "Partial data extracted",
        reasoning: reasoning || "Data was partially extracted from truncated response",
        claims: claims,
        heatmap: heatmap
      };
    }
  } catch (e) {
    console.log("Partial extraction error:", e);
  }
  
  return null;
}

export async function runHallucinationCheck(
  prompt: string,
  response: string,
  context: string,
  modelName: string = "openai/gpt-4o-mini"
): Promise<AuditResult> {
  const userPrompt = `
## AUDIT REQUEST

### Original Prompt:
${prompt}

### AI Response to Verify:
${response}

### Reference Context:
${context || "No external context provided"}

---

Conduct a FORENSIC-LEVEL hallucination audit. Return ONLY valid JSON. Start with { and end with }.
`;

  const messages = [
    { role: "system", content: getDetailedSystemPrompt() },
    { role: "user", content: userPrompt }
  ];

  try {
    const responseText = await makeOpenRouterRequest(modelName, messages);
    
    console.log("=== API Response ===", responseText?.length, "chars");

    const extractedJSON = extractJSON(responseText || '');

    if (!extractedJSON) {
      console.log("Extraction failed, trying partial...");
      
      const partialResult = tryExtractPartialData(responseText || '');
      if (partialResult) {
        return partialResult;
      }
      
      if (modelName !== "google/gemini-2.0-flash-exp") {
        try {
          const fallbackResult = await makeOpenRouterRequest("google/gemini-2.0-flash-exp", messages, 1);
          const fallbackExtracted = extractJSON(fallbackResult);
          if (fallbackExtracted) {
            const parsedResult = JSON.parse(fallbackExtracted) as AuditResult;
            return {
              auditScore: Math.min(100, Math.max(0, parsedResult.auditScore ?? 0)),
              riskLevel: parsedResult.riskLevel ?? "CRITICAL",
              summary: parsedResult.summary ?? "No summary",
              reasoning: parsedResult.reasoning ?? "No reasoning",
              claims: parsedResult.claims ?? [],
              heatmap: parsedResult.heatmap ?? []
            };
          }
        } catch {}
      }
      
      return {
        auditScore: 0,
        riskLevel: "CRITICAL",
        summary: "Error: Failed to parse API response",
        reasoning: `Could not extract valid JSON. Raw: ${(responseText || 'EMPTY').slice(0, 200)}`,
        claims: [],
        heatmap: [],
      };
    }

    try {
      const parsedResult = JSON.parse(extractedJSON) as AuditResult;
      
      if (!parsedResult.auditScore && parsedResult.auditScore !== 0) {
        throw new Error("Missing auditScore");
      }
      
      return {
        auditScore: Math.min(100, Math.max(0, parsedResult.auditScore ?? 0)),
        riskLevel: parsedResult.riskLevel ?? "CRITICAL",
        summary: parsedResult.summary ?? "No summary provided",
        reasoning: parsedResult.reasoning ?? "No reasoning provided",
        claims: parsedResult.claims ?? [],
        heatmap: parsedResult.heatmap ?? []
      };
    } catch (parseError) {
      const isTruncated = extractedJSON.trim().endsWith('"') || 
                          extractedJSON.trim().endsWith(',') ||
                          extractedJSON.trim().endsWith(':') ||
                          !extractedJSON.trim().endsWith('}');
      
      if (isTruncated) {
        const partialResult = tryExtractPartialData(extractedJSON);
        if (partialResult) {
          return partialResult;
        }
      }
      
      return {
        auditScore: 0,
        riskLevel: "CRITICAL",
        summary: "Error: Failed to parse API response",
        reasoning: `Parse error: ${String(parseError)}`,
        claims: [],
        heatmap: []
      };
    }
  } catch (error) {
    const errorMsg = String(error);
    console.error("API Error:", errorMsg);
    
    if (errorMsg.includes("429") || errorMsg.includes("quota")) {
      throw new Error("API Rate Limit: Too many requests. Please wait and try again.");
    }
    if (errorMsg.includes("insufficient credits") || errorMsg.includes("billing")) {
      throw new Error("API Billing Issue: Check your Open Router account credits.");
    }
    if (errorMsg.includes("User not found") || errorMsg.includes("invalid API key")) {
      throw new Error("API Authentication Error: Invalid API key.");
    }
    if (errorMsg.includes("401") || errorMsg.includes("403")) {
      throw new Error("API Authorization Error: Check your API key.");
    }
    throw error;
  }
}

export async function chatWithAudit(
  message: string,
  auditResult: AuditResult,
  history: { role: "user" | "model"; parts: { text: string }[] }[]
): Promise<string> {
  const systemInstruction = `
You are the VeriTrust Audit Assistant.

Current Audit:
- Score: ${auditResult.auditScore}%
- Risk Level: ${auditResult.riskLevel}
- Claims: ${auditResult.claims.length}

Be thorough and precise.
`;

  const messages = [
    { role: "system", content: systemInstruction },
    ...history.map(m => ({
      role: m.role === "model" ? "assistant" : "user",
      content: m.parts[0]?.text || ""
    })),
    { role: "user", content: message }
  ];

  try {
    const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": window.location.origin || "http://localhost:5173",
        "X-Title": "VeriTrust"
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: messages,
        temperature: 0.3,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `API Error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || "I'm sorry, I couldn't process that request.";
  } catch (error) {
    const errorMsg = String(error);
    console.error("Chat error:", errorMsg);
    throw error;
  }
}

export async function generateSpeech(text: string): Promise<string | null> {
  try {
    if (!('speechSynthesis' in window)) {
      return null;
    }

    const cleanText = text
      .replace(/[*#>`~_]/g, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3000);

    if (!cleanText) return null;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.9;
    utterance.pitch = 1.0;

    return new Promise((resolve) => {
      utterance.onstart = () => resolve('speaking');
      utterance.onerror = () => resolve(null);
      speechSynthesis.speak(utterance);
      resolve('speaking');
    });
  } catch (error) {
    return null;
  }
}

export function isSpeechSupported(): boolean {
  return 'speechSynthesis' in window;
}

export function stopSpeech(): void {
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
  }
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GEMINI_API_KEY: string;
  readonly VITE_OPENROUTER_API_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}




