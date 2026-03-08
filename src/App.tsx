import React, { useState, useRef, useEffect } from 'react';
import { 
  ShieldCheck, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Info, 
  Volume2, 
  Zap, 
  LayoutDashboard, 
  FileText, 
  Database,
  Loader2,
  MessageSquare,
  ChevronRight,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { runHallucinationCheck, generateSpeech, chatWithAudit, stopSpeech, isSpeechSupported, type AuditResult, type Claim } from './services/geminiService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Tab = 'OVERVIEW' | 'CLAIMS' | 'EVIDENCE';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [context, setContext] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('OVERVIEW');
const [model, setModel] = useState<'openai/gpt-4o-mini' | 'anthropic/claude-3-haiku' | 'google/gemini-2.0-flash-exp'>('openai/gpt-4o-mini');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [chatIsSpeaking, setChatIsSpeaking] = useState(false);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  const handleRunCheck = async () => {
    if (!prompt || !aiResponse) return;
    setIsAnalyzing(true);
    setChatMessages([]);
    try {
      const data = await runHallucinationCheck(prompt, aiResponse, context, model);
      setResult(data);
    } catch (error) {
      console.error("Analysis failed:", error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      setResult({
        auditScore: 0,
        riskLevel: "CRITICAL",
        summary: `Error: ${errorMsg}`,
        reasoning: "The analysis encountered an error. Check the browser console for details.",
        claims: [],
        heatmap: [],
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chatInput.trim() || !result || isChatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', text: userMessage }]);
    setIsChatLoading(true);

    try {
      const history = chatMessages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));

      const responseText = await chatWithAudit(userMessage, result, history);
      setChatMessages(prev => [...prev, { role: 'model', text: responseText }]);
      
      // Auto-speak chat response using browser's Web Speech API
      handleChatTTS(responseText);
    } catch (error) {
      console.error("Chat failed:", error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      setChatMessages(prev => [...prev, { role: 'model', text: `Error: ${errorMsg}` }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleTTS = async () => {
    if (!result) return;

    // Check if speech is supported
    if (!isSpeechSupported()) {
      alert("Text-to-speech is not supported in your browser.");
      return;
    }

    // If currently speaking, stop it
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);
    try {
      // Clean text for speech - remove markdown and limit length
      const cleanText = result.summary
        .replace(/[*#>`~_]/g, '')
        .replace(/\n+/g, '. ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 3000);

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      
      // Set up event handlers
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      
      // Get available voices
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => 
        v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha'))
      ) || voices.find(v => v.lang.startsWith('en'));
      
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      window.speechSynthesis.speak(utterance);
    } catch (error) {
      console.error("TTS generation failed:", error);
      setIsSpeaking(false);
    }
  };

  const handleChatTTS = async (text: string) => {
    // Check if speech is supported
    if (!isSpeechSupported()) return;

    // Stop any current speech
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    try {
      // Clean text for speech
      const cleanText = text
        .replace(/[*#>`~_]/g, '')
        .replace(/\n+/g, '. ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2000);

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      
      // Set up event handlers for chat TTS
      utterance.onend = () => setChatIsSpeaking(false);
      utterance.onerror = () => setChatIsSpeaking(false);
      
      // Get available voices for chat
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => 
        v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha'))
      ) || voices.find(v => v.lang.startsWith('en'));
      
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      // Start speaking
      setChatIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      console.error("Chat TTS failed:", error);
      setChatIsSpeaking(false);
    }
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'LOW': return 'text-emerald-600 bg-emerald-50 border-emerald-100';
      case 'MEDIUM': return 'text-amber-600 bg-amber-50 border-amber-100';
      case 'HIGH': return 'text-orange-600 bg-orange-50 border-orange-100';
      case 'CRITICAL': return 'text-rose-600 bg-rose-50 border-rose-100';
      default: return 'text-slate-600 bg-slate-50 border-slate-100';
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Header */}
      <header className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-black rounded-lg flex items-center justify-center">
            <ShieldCheck className="text-white w-5 h-5" />
          </div>
          <span className="font-bold text-xl tracking-tight italic">VeriTrust</span>
        </div>

        <div className="flex items-center gap-6">
        <div className="flex bg-slate-100 p-1 rounded-full">
            <button 
              onClick={() => setModel('openai/gpt-4o-mini')}
              className={cn(
                "px-4 py-1.5 rounded-full text-xs font-semibold transition-all uppercase tracking-wider",
                model === 'openai/gpt-4o-mini' ? "bg-white text-black shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              GPT-4o Mini (Fast)
            </button>
            <button 
              onClick={() => setModel('anthropic/claude-3-haiku')}
              className={cn(
                "px-4 py-1.5 rounded-full text-xs font-semibold transition-all uppercase tracking-wider",
                model === 'anthropic/claude-3-haiku' ? "bg-white text-black shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              Claude Haiku (Deep)
            </button>
          </div>
          
          <div className="flex items-center gap-2 text-emerald-600 text-xs font-bold uppercase tracking-widest">
            <Zap className="w-4 h-4 fill-emerald-600" />
            Intelligence Active
          </div>
          
          <span className="text-slate-400 text-[10px] font-mono">V1.3.0</span>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - Inputs */}
        <aside className="w-[400px] border-r border-slate-200 bg-white p-6 overflow-y-auto flex flex-col gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-slate-400 text-[10px] font-bold uppercase tracking-widest">
              <Search className="w-3 h-3" />
              Analysis Parameters
              <div className="ml-auto flex items-center gap-1 font-mono">
                <Info className="w-3 h-3" />
                Model: {model === 'openai/gpt-4o-mini' ? 'GPT-4o Mini' : model === 'anthropic/claude-3-haiku' ? 'Claude Haiku' : 'Gemini Flash'}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Original Prompt</label>
              <textarea 
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Enter the prompt that generated the response..."
                className="input-field h-32 text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">AI Response to Verify</label>
              <textarea 
                value={aiResponse}
                onChange={(e) => setAiResponse(e.target.value)}
                placeholder="Paste the AI response you want to audit..."
                className="input-field h-64 text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Reference Context (Optional)</label>
              <textarea 
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Provide any source material or context the AI should have used..."
                className="input-field h-24 text-sm leading-relaxed"
              />
            </div>
          </div>

          <button 
            onClick={handleRunCheck}
            disabled={isAnalyzing || !prompt || !aiResponse}
            className={cn(
              "w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all",
              isAnalyzing || !prompt || !aiResponse 
                ? "bg-slate-200 text-slate-400 cursor-not-allowed" 
                : "bg-black text-white hover:bg-slate-800 active:scale-[0.98]"
            )}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Analyzing Hallucinations...
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5" />
                Run Hallucination Check
              </>
            )}
          </button>
        </aside>

        {/* Right Panel - Results */}
        <section className="flex-1 bg-[#F8FAFC] overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            {!result && !isAnalyzing ? (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="h-full flex flex-col items-center justify-center text-center gap-4"
              >
                <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-full flex items-center justify-center">
                  <FileText className="w-8 h-8 text-slate-300" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-serif italic text-slate-800">Awaiting Audit</h2>
                  <p className="text-slate-400 text-xs uppercase tracking-widest font-bold">Results will appear here</p>
                </div>
              </motion.div>
            ) : isAnalyzing ? (
              <div className="space-y-8">
                <div className="grid grid-cols-3 gap-6">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-32 glass-card animate-pulse-subtle bg-slate-50" />
                  ))}
                </div>
                <div className="h-96 glass-card animate-pulse-subtle bg-slate-50" />
              </div>
            ) : (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-8 max-w-5xl mx-auto"
              >
                {/* Stats Cards */}
                <div className="grid grid-cols-3 gap-6">
                  <div className="glass-card p-6 flex flex-col justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Audit Score</span>
                    <div className="flex items-baseline gap-2 mt-2">
                      <span className={cn(
                        "text-5xl font-bold",
                        result.auditScore > 80 ? "text-emerald-600" : result.auditScore > 50 ? "text-amber-600" : "text-rose-600"
                      )}>
                        {result.auditScore}%
                      </span>
                    </div>
                  </div>

                  <div className="glass-card p-6 flex flex-col justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Risk Level</span>
                    <div className="mt-2">
                      <span className={cn(
                        "px-4 py-1.5 rounded-full text-xs font-bold border",
                        getRiskColor(result.riskLevel)
                      )}>
                        {result.riskLevel}
                      </span>
                    </div>
                  </div>

                  <div className="glass-card p-6 flex flex-col justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Claims Verified</span>
                    <div className="flex items-baseline gap-2 mt-2">
                      <span className="text-5xl font-bold text-slate-800">
                        {result.claims.filter(c => c.status === 'VERIFIED').length}/{result.claims.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="bg-slate-200/50 p-1 rounded-xl flex gap-1">
                  {(['OVERVIEW', 'CLAIMS', 'EVIDENCE'] as Tab[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={cn(
                        "flex-1 py-2.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                        activeTab === tab ? "bg-white text-black shadow-sm" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div className="glass-card p-8 min-h-[500px]">
                  {activeTab === 'OVERVIEW' && (
                    <div className="space-y-10">
                      <section className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-amber-600">
                            <Zap className="w-4 h-4 fill-amber-600" />
                            <h3 className="text-[10px] font-bold uppercase tracking-widest">Executive Audit Summary</h3>
                          </div>
                          <button 
                            onClick={handleTTS}
                            disabled={isSpeaking}
                            className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400 hover:text-black"
                          >
                            <Volume2 className={cn("w-5 h-5", isSpeaking && "animate-pulse text-black")} />
                          </button>
                        </div>
                        <div className="prose prose-slate prose-sm max-w-none text-slate-600 leading-relaxed">
                          <Markdown>{result.summary}</Markdown>
                        </div>
                      </section>

                      <section className="space-y-4">
                        <div className="flex items-center gap-2 text-slate-800">
                          <LayoutDashboard className="w-4 h-4" />
                          <h3 className="text-[10px] font-bold uppercase tracking-widest">Hallucination Heatmap</h3>
                        </div>
                        <div className="flex flex-wrap gap-1 p-4 bg-slate-50 rounded-xl border border-slate-100">
                          {result.heatmap.map((segment, i) => (
                            <span 
                              key={i}
                              className={cn(
                                "px-1.5 py-0.5 rounded text-sm transition-all cursor-default",
                                segment.type === 'hallucination' ? "bg-rose-100 text-rose-800 border-b-2 border-rose-400" :
                                segment.type === 'uncertain' ? "bg-amber-100 text-amber-800 border-b-2 border-amber-400" :
                                "text-slate-700"
                              )}
                            >
                              {segment.text}
                            </span>
                          ))}
                        </div>
                      </section>

                      <section className="space-y-4">
                        <div className="flex items-center gap-2 text-slate-800">
                          <MessageSquare className="w-4 h-4" />
                          <h3 className="text-[10px] font-bold uppercase tracking-widest">Explainable AI Reasoning</h3>
                        </div>
                        <div className="p-6 bg-slate-50 rounded-xl italic text-slate-500 text-xs leading-relaxed border border-slate-100">
                          {result.reasoning}
                        </div>
                      </section>
                    </div>
                  )}

                  {activeTab === 'CLAIMS' && (
                    <div className="space-y-4">
                      {result.claims.map((claim, i) => (
                        <div key={i} className="p-6 border border-slate-100 rounded-xl hover:border-slate-200 transition-all group">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-2 flex-1">
                              <div className="flex items-center gap-2">
                                {claim.status === 'VERIFIED' ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                ) : claim.status === 'DISPUTED' ? (
                                  <XCircle className="w-4 h-4 text-rose-500" />
                                ) : (
                                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                                )}
                                <span className={cn(
                                  "text-[10px] font-bold uppercase tracking-widest",
                                  claim.status === 'VERIFIED' ? "text-emerald-600" : claim.status === 'DISPUTED' ? "text-rose-600" : "text-amber-600"
                                )}>
                                  {claim.status}
                                </span>
                              </div>
                              <p className="text-sm font-medium text-slate-800">{claim.text}</p>
                              <p className="text-xs text-slate-500 leading-relaxed">{claim.reasoning}</p>
                            </div>
                            <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'EVIDENCE' && (
                    <div className="space-y-8">
                      <div className="flex items-center gap-2 text-slate-800">
                        <Database className="w-4 h-4" />
                        <h3 className="text-[10px] font-bold uppercase tracking-widest">Knowledge Graph & Web Validation</h3>
                      </div>
                      <div className="grid grid-cols-1 gap-4">
                        {result.claims.flatMap(c => c.evidence).map((evidence, i) => (
                          <div key={i} className="flex items-center gap-4 p-4 bg-white border border-slate-100 rounded-xl shadow-sm">
                            <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center shrink-0">
                              <ExternalLink className="w-4 h-4 text-slate-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-slate-700 truncate">{evidence}</p>
                              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mt-1">Verified Source</p>
                            </div>
                          </div>
                        ))}
                        {result.claims.every(c => c.evidence.length === 0) && (
                          <div className="text-center py-12 text-slate-400 italic text-sm">
                            No external evidence links generated for this audit.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

      {/* Footer / Status */}
      <footer className="h-10 border-t border-slate-200 bg-white px-6 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            System Ready
          </div>
          <div className="w-px h-3 bg-slate-200" />
          <div className="flex items-center gap-1.5">
            <Zap className="w-3 h-3" />
            100x Speed Research Active
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span>Safety Mode: Enabled</span>
          <div className="w-px h-3 bg-slate-200" />
          <span>© 2026 VeriTrust Intelligence</span>
        </div>
      </footer>

      <audio 
        className="hidden" 
      />

      {/* Floating Chat Box */}
      <AnimatePresence>
        {isChatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-20 right-6 w-96 h-[500px] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col z-30 overflow-hidden"
          >
            <div className="p-4 border-b border-slate-100 bg-black text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-widest">Audit Assistant</span>
                {chatIsSpeaking && <Volume2 className="w-4 h-4 animate-pulse ml-1" />}
              </div>
              <div className="flex items-center gap-1">
                <button 
                  onClick={() => {
                    if (chatIsSpeaking) {
                      stopSpeech();
                      setChatIsSpeaking(false);
                    } else if (chatMessages.length > 0) {
                      const lastBotMsg = [...chatMessages].reverse().find(m => m.role === 'model');
                      if (lastBotMsg) {
                        handleChatTTS(lastBotMsg.text);
                        setChatIsSpeaking(true);
                      }
                    }
                  }}
                  className="hover:bg-white/10 p-1 rounded-lg transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button 
                  onClick={() => {
                    if (chatIsSpeaking) {
                      stopSpeech();
                      setChatIsSpeaking(false);
                    }
                    setIsChatOpen(false);
                  }}
                  className="hover:bg-white/10 p-1 rounded-lg transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
              {chatMessages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                  <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6 text-slate-400" />
                  </div>
                  <p className="text-xs text-slate-500 font-medium">Ask me anything about the audit results.</p>
                </div>
              )}
              {chatMessages.map((msg, i) => (
                <div 
                  key={i} 
                  className={cn(
                    "max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed",
                    msg.role === 'user' 
                      ? "bg-black text-white ml-auto rounded-tr-none" 
                      : "bg-white text-slate-700 border border-slate-100 mr-auto rounded-tl-none shadow-sm"
                  )}
                >
                  {msg.text}
                </div>
              ))}
              {isChatLoading && (
                <div className="bg-white text-slate-700 border border-slate-100 mr-auto rounded-2xl rounded-tl-none p-3 shadow-sm flex items-center gap-2">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span className="text-[10px] font-bold uppercase tracking-widest animate-pulse">Thinking...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-100 bg-white flex gap-2">
              <input 
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type your question..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-black/5"
              />
              <button 
                type="submit"
                disabled={!chatInput.trim() || isChatLoading || !result}
                className="w-10 h-10 bg-black text-white rounded-xl flex items-center justify-center hover:bg-slate-800 disabled:bg-slate-200 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Chat Button */}
      <button 
        onClick={() => setIsChatOpen(!isChatOpen)}
        className={cn(
          "fixed bottom-6 right-6 w-12 h-12 rounded-xl shadow-lg flex items-center justify-center hover:scale-110 transition-all z-20",
          isChatOpen ? "bg-rose-500 text-white" : "bg-black text-white"
        )}
      >
        {isChatOpen ? <XCircle className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </button>
    </div>
  );
}
