import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Loader2, Sparkles, Wand2, ChevronRight, Lightbulb } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import ChatMessage from '../components/ChatMessage';
import { callLLM, extractBrief } from '../services/api';
import { useToast } from '../components/Toast';
import { extractJSON } from '../utils/parseJSON';

const TEMPLATES = [
  { label: '🚀 Startup Pitch', prompt: "I need a startup pitch deck for potential investors. We're building an AI-powered tool." },
  { label: '📊 Quarterly Review', prompt: "I need a quarterly business review presentation for the leadership team." },
  { label: '🎯 Product Launch', prompt: "I'm launching a new product and need a presentation for the press event." },
  { label: '📚 Education', prompt: "I need an educational presentation about a technical topic for a conference." },
];

const ClientChat = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    chatHistory, addMessage, models, setStep, setClientBrief, setProjectName,
  } = useAppStore();

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatHistory]);

  // Initial greeting
  const greetedRef = useRef(false);
  useEffect(() => {
    const currentHistory = useAppStore.getState().chatHistory;
    if (currentHistory.length === 0 && !greetedRef.current) {
      greetedRef.current = true;
      addMessage({
        role: 'assistant',
        content: "Hello! I'm your SlideCraft AI consultant. I'll help you plan a professional presentation.\n\nTo get started, tell me:\n• **What's the topic** of your presentation?\n• **Who is your audience?**\n\nOr pick a template below to get started quickly!",
      });
    }
  }, []);

  // Auto-resize textarea
  const adjustTextarea = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 150) + 'px';
    }
  };

  const handleSend = async (text?: string) => {
    const msg = text || input.trim();
    if (!msg || isLoading) return;

    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    addMessage({ role: 'user', content: msg });
    setIsLoading(true);

    try {
      const historyText = chatHistory.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n');
      const messages = [
        {
          role: 'system',
          content: "You are a professional presentation consultant. Interview the client to gather: Topic, Audience, Goal, Slide count, Tone, Visual style, Key points, Required sections, and Call to action. Be concise, friendly, professional. Ask 1-2 questions at a time. Use markdown formatting (bold, lists) in your responses.",
        },
        {
          role: 'user',
          content: `History:\n${historyText}\n\nClient's message: ${msg}\n\nContinue the interview.`,
        },
      ];

      const response = await callLLM(models.briefModel, messages);
      const assistantContent = response.choices[0].message.content;
      addMessage({ role: 'assistant', content: assistantContent });
    } catch (error) {
      console.error('Chat error:', error);
      toast.error('Chat failed', error instanceof Error ? error.message : 'Check your API configuration.');
      addMessage({ role: 'assistant', content: "I'm sorry, I encountered an error. Please try again." });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFinalize = async () => {
    setIsExtracting(true);
    try {
      const historyText = chatHistory.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n');

      // Extract Brief only — plan creation happens in BriefReview
      const briefResponse = await extractBrief(models.briefModel, historyText);
      const briefData = extractJSON(briefResponse.choices[0].message.content);
      setClientBrief(briefData as any);

      if ((briefData as any).projectTitle) {
        setProjectName((briefData as any).projectTitle);
      }

      setStep('brief');
      navigate('/brief-review');
      toast.success('Brief extracted!', 'Review and edit the brief before creating a plan.');
    } catch (error) {
      console.error('Finalization error:', error);
      toast.error(
        'Failed to extract brief',
        error instanceof Error ? error.message : 'Check console for details',
        { label: 'Retry', onClick: handleFinalize }
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const isReady = chatHistory.filter(m => m.role === 'user').length >= 2;

  return (
    <div className="flex flex-col h-full bg-base">
      {/* Header */}
      <div className="px-6 md:px-8 py-4 border-b border-subtle flex justify-between items-center glass-dark">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-400" />
            Requirement Gathering
          </h2>
          <p className="text-xs text-secondary">Chat with AI to define your presentation strategy</p>
        </div>

        <motion.button
          whileHover={isReady ? { scale: 1.02 } : {}}
          whileTap={isReady ? { scale: 0.98 } : {}}
          onClick={handleFinalize}
          disabled={!isReady || isExtracting}
          className={`px-5 py-2.5 rounded-xl font-medium flex items-center gap-2 transition-all text-sm
            ${isReady
              ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20'
              : 'bg-muted text-faint cursor-not-allowed'
            }`}
        >
          {isExtracting ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Extracting...</>
          ) : (
            <><Wand2 className="w-4 h-4" /> Extract Brief <ChevronRight className="w-4 h-4" /></>
          )}
        </motion.button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 md:p-10">
        <div className="max-w-3xl mx-auto">
          <AnimatePresence>
            {chatHistory.map((msg) => (
              <ChatMessage key={msg.id} role={msg.role} content={msg.content} />
            ))}
          </AnimatePresence>

          {isLoading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start mb-6">
              <div className="bg-surface border border-default p-4 rounded-2xl rounded-tl-none flex items-center gap-2">
                <div className="flex gap-1">
                  <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.4, delay: 0 }}
                    className="w-2 h-2 rounded-full bg-blue-400" />
                  <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.4, delay: 0.2 }}
                    className="w-2 h-2 rounded-full bg-blue-400" />
                  <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.4, delay: 0.4 }}
                    className="w-2 h-2 rounded-full bg-blue-400" />
                </div>
                <span className="text-xs text-faint ml-1">AI is thinking...</span>
              </div>
            </motion.div>
          )}

          {/* Templates — show only at start */}
          {chatHistory.length <= 1 && !isLoading && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
              className="mt-6">
              <div className="flex items-center gap-2 mb-3 text-secondary">
                <Lightbulb className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold uppercase tracking-wider">Quick Start Templates</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TEMPLATES.map((t) => (
                  <button key={t.label} onClick={() => handleSend(t.prompt)}
                    className="text-left p-3 rounded-xl bg-surface border border-subtle hover:border-blue-500/30 hover:bg-blue-500/5 transition-colors group">
                    <span className="text-sm font-medium text-secondary group-hover:text-primary">{t.label}</span>
                    <p className="text-[11px] text-faint mt-0.5 line-clamp-1">{t.prompt}</p>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Input */}
      <div className="p-4 md:p-6 border-t border-subtle glass-dark">
        <div className="max-w-3xl mx-auto relative">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); adjustTextarea(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
            }}
            placeholder="Tell me about your presentation..."
            rows={1}
            className="w-full bg-surface border border-default rounded-2xl px-6 py-4 pr-16 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all placeholder:text-faint text-primary resize-none leading-relaxed"
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || isLoading}
            className={`absolute right-2 bottom-2 p-3 rounded-xl transition-all
              ${input.trim() && !isLoading ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-faint'}`}
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
        <div className="flex items-center justify-between max-w-3xl mx-auto mt-2 px-2">
          <p className="text-[10px] text-faint">
            Press Enter to send · Shift+Enter for new line
          </p>
          {!isReady && (
            <p className="text-[10px] text-faint">
              💡 Send at least 2 messages to enable brief extraction
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default ClientChat;
