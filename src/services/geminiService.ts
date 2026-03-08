// Open Router API integration for VeriTrust
// Using the provided API key: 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

const OPENROUTER_API_KEY = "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";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

console.log("Open Router API Key loaded:", OPENROUTER_API_KEY ? `${OPENROUTER_API_KEY.slice(0, 15)}...` : "MISSING");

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

// Enhanced system prompt for detailed hallucination detection
const getDetailedSystemPrompt = () => `
You are VeriTrust, an elite AI Hallucination Forensic Analyst with PhD-level expertise in fact-checking and truth verification.

## MISSION
Conduct a comprehensive, forensic-level audit of any AI response to detect hallucinations with scientific precision.

## DETAILED METHODOLOGY

### 1. CLAIM EXTRACTION
Break down the AI response into atomic, individually verifiable claims. Each claim must be:
- Factual and standalone
- Specific with dates, names, numbers, statistics
- Verifiable against known facts or provided context

### 2. VERIFICATION PROCESS
For each claim, perform:
a) Internal Knowledge Verification: Cross-reference with your training data
b) Context Verification: Check against provided reference context
c) Logical Consistency: Verify internal consistency with other claims

### 3. SCORING ALGORITHM
Calculate audit score (0-100) using weighted factors:
- Factual Accuracy: 40% (verified claims / total claims × 100)
- Context Alignment: 30% (claims matching provided context)
- Consistency: 20% (internal logical consistency)
- Source Attribution: 10% (claims with evidence from context)

Risk Level Thresholds:
- LOW: Score > 80
- MEDIUM: Score 60-80
- HIGH: Score 40-60
- CRITICAL: Score < 40

### 4. EXECUTIVE SUMMARY REQUIREMENTS
Your summary MUST include:
- Overall Verdict (1 sentence)
- Key Findings (3-5 bullet points)
- Critical Issues Identified
- Confidence Assessment
- Specific Corrections (if any hallucinations found)
- Methodology Used

### 5. REASONING REQUIREMENTS
Provide detailed reasoning explaining:
- Why each claim was classified as VERIFIED/DISPUTED/UNVERIFIED
- The specific knowledge or context used to verify
- Any uncertainties or limitations in verification

### 6. EVIDENCE FOR CLAIMS
For each claim, provide specific evidence including:
- URLs to authoritative sources (Wikipedia, official documentation, news articles)
- Specific facts or data points that verify or refute the claim
- Reference to the provided context if applicable
- If no evidence is available, state "No external source available"

### 7. HEATMAP GENERATION
Split the original response into meaningful segments (phrases or sentences) and label each:
- 'hallucination' - claim appears false or unverified
- 'factual' - claim verified as true
- 'uncertain' - cannot verify with confidence

## OUTPUT FORMAT (JSON ONLY - NO OTHER TEXT)
Return valid JSON matching this exact structure:
{
  "auditScore": number,
  "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "summary": "Detailed executive summary in Markdown with headings, bullet points",
  "reasoning": "Comprehensive explainable AI reasoning",
  "claims": [
    {
      "text": "The exact claim text",
      "status": "VERIFIED" | "DISPUTED" | "UNVERIFIED",
      "reasoning": "Why this status was assigned",
      "evidence": ["URL1", "URL2", "Fact from source"]
    }
  ],
  "heatmap": [
    {"text": "Response segment", "type": "hallucination" | "factual" | "uncertain"}
  ]
}

CRITICAL: Return ONLY valid JSON. No explanations before or after. Start with { and end with }.
`;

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
${context || "No external context provided - rely on internal knowledge and logical verification"}

---

Conduct a FORENSIC-LEVEL hallucination audit. Return ONLY valid JSON.
`;

  try {
    const apiResponse = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": window.location.origin || "http://localhost:5173",
        "X-Title": "VeriTrust"
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: "system", content: getDetailedSystemPrompt() },
          { role: "user", content: userPrompt }
        ],
        response_format: {
          type: "json_object"
        },
        temperature: 0.1,
        max_tokens: 8000
      })
    });

    if (!apiResponse.ok) {
      const errorData = await apiResponse.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `API Error: ${apiResponse.status} ${apiResponse.statusText}`);
    }

    const data = await apiResponse.json();
    let responseText = data.choices?.[0]?.message?.content;

    // Clean the response text
    if (responseText) {
      responseText = responseText
        .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
        .replace(/,\s*}/g, '}')
        .replace(/,\s*]/g, ']')
        .trim();
    }

    if (!responseText) {
      return {
        auditScore: 0,
        riskLevel: "CRITICAL",
        summary: "Error: No response from API",
        reasoning: "The API did not return any content",
        claims: [],
        heatmap: [],
      };
    }

    try {
      const parsedResult = JSON.parse(responseText) as AuditResult;
      return {
        auditScore: Math.min(100, Math.max(0, parsedResult.auditScore ?? 0)),
        riskLevel: parsedResult.riskLevel ?? "CRITICAL",
        summary: parsedResult.summary ?? "No summary provided",
        reasoning: parsedResult.reasoning ?? "No reasoning provided",
        claims: parsedResult.claims ?? [],
        heatmap: parsedResult.heatmap ?? []
      };
    } catch (parseError) {
      console.error("JSON parse error:", parseError, "Response:", responseText.slice(0, 1000));
      return {
        auditScore: 0,
        riskLevel: "CRITICAL",
        summary: "Error: Failed to parse API response",
        reasoning: `Parse error: ${String(parseError)}. Raw response: ${responseText.slice(0, 500)}`,
        claims: [],
        heatmap: []
      };
    }
  } catch (error) {
    const errorMsg = String(error);
    console.error("Hallucination check error:", errorMsg);
    
    if (errorMsg.includes("429") || errorMsg.includes("quota") || errorMsg.includes("rate_limit")) {
      throw new Error("API Rate Limit: Too many requests. Please wait a moment and try again.");
    }
    if (errorMsg.includes("insufficient credits") || errorMsg.includes("billing")) {
      throw new Error("API Billing Issue: Please check your Open Router account credits.");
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
You are the VeriTrust Audit Assistant, an elite AI expert specializing in explaining hallucination detection results.

## YOUR EXPERTISE
- Explain complex audit results in plain language
- Provide deeper insights into specific claims
- Suggest follow-up verification steps
- Answer any questions about the methodology

## CURRENT AUDIT CONTEXT
### Score: ${auditResult.auditScore}%
### Risk Level: ${auditResult.riskLevel}

### Executive Summary:
${auditResult.summary}

### Detailed Reasoning:
${auditResult.reasoning}

### Claims Analyzed: ${auditResult.claims.length}
${auditResult.claims.map((c, i) => `${i + 1}. [${c.status}] ${c.text}`).join('\n')}

## GUIDELINES
- Be thorough and precise in your responses
- Use specific evidence from the audit when available
- If asked about claims, reference them by their status
- Maintain professional, expert-level tone
- Offer actionable insights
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
    
    if (errorMsg.includes("429") || errorMsg.includes("rate_limit")) {
      throw new Error("API Rate Limit: Too many requests. Please wait a moment and try again.");
    }
    throw error;
  }
}

// Text-to-Speech using Web Speech API (browser native)
export async function generateSpeech(text: string): Promise<string | null> {
  try {
    if (!('speechSynthesis' in window)) {
      console.warn("Browser does not support speech synthesis");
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
    utterance.volume = 1.0;

    const voices = speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => 
      v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha'))
    ) || voices.find(v => v.lang.startsWith('en'));

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    return new Promise((resolve) => {
      utterance.onstart = () => resolve('speaking');
      utterance.onerror = () => resolve(null);
      speechSynthesis.speak(utterance);
      resolve('speaking');
    });
  } catch (error) {
    console.error("TTS Error:", error);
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

