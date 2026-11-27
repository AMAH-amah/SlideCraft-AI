import { motion } from 'framer-motion';
import { User, Bot, Copy, Check } from 'lucide-react';
import { useState } from 'react';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
}

/** Simple markdown-like rendering for bold, lists, and line breaks */
function renderContent(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    // Bold: **text** or __text__
    const parts = line.split(/(\*\*[^*]+\*\*|__[^_]+__)/g);
    const rendered = parts.map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j} className="font-semibold text-primary">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('__') && part.endsWith('__')) {
        return <strong key={j} className="font-semibold text-primary">{part.slice(2, -2)}</strong>;
      }
      return part;
    });

    // Bullet points
    const trimmed = line.trim();
    if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={i} className="flex items-start gap-2 ml-1 my-0.5">
          <span className="text-blue-400 mt-1 text-xs">●</span>
          <span>{rendered.map((r, k) => typeof r === 'string' ? r.replace(/^[•\-*]\s/, '') : r)}</span>
        </div>
      );
    }

    // Numbered lists
    const numMatch = trimmed.match(/^(\d+)\.\s/);
    if (numMatch) {
      return (
        <div key={i} className="flex items-start gap-2 ml-1 my-0.5">
          <span className="text-blue-400 text-xs font-mono mt-0.5 min-w-[1rem] text-right">{numMatch[1]}.</span>
          <span>{rendered.map((r, k) => typeof r === 'string' ? r.replace(/^\d+\.\s/, '') : r)}</span>
        </div>
      );
    }

    // Empty line = spacer
    if (trimmed === '') {
      return <div key={i} className="h-2" />;
    }

    return <p key={i} className="my-0.5">{rendered}</p>;
  });
}

const ChatMessage = ({ role, content }: ChatMessageProps) => {
  const isAssistant = role === 'assistant';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      className={`flex w-full mb-5 ${isAssistant ? 'justify-start' : 'justify-end'}`}
    >
      <div className={`flex max-w-[85%] ${isAssistant ? 'flex-row' : 'flex-row-reverse'} gap-3 group`}>
        <div className={`
          w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-1
          ${isAssistant
            ? 'bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-500/20'
            : 'bg-elevated text-secondary'
          }
        `}>
          {isAssistant ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
        </div>

        <div className="relative">
          <div className={`
            p-4 rounded-2xl text-sm leading-relaxed
            ${isAssistant
              ? 'bg-surface border border-default text-primary rounded-tl-none'
              : 'bg-blue-600 text-white rounded-tr-none shadow-lg shadow-blue-600/15'
            }
          `}>
            {isAssistant ? renderContent(content) : content}
          </div>

          {/* Copy button */}
          {isAssistant && (
            <button
              onClick={handleCopy}
              className="absolute -bottom-1 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-faint hover:text-primary hover:bg-elevated"
              title="Copy message"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default ChatMessage;
