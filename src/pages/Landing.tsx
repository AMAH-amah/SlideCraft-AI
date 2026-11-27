import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Sparkles, MessageSquare, Layout, Code, Play, ArrowRight } from 'lucide-react';

const Landing = () => {
  const navigate = useNavigate();

  const features = [
    {
      icon: <MessageSquare className="w-6 h-6 text-blue-400" />,
      title: "Chat with your client",
      description: "Our AI gathers all requirements through a natural conversation."
    },
    {
      icon: <Layout className="w-6 h-6 text-purple-400" />,
      title: "AI plans the presentation",
      description: "A strategist model creates a comprehensive slide-by-slide plan."
    },
    {
      icon: <Code className="w-6 h-6 text-emerald-400" />,
      title: "AI generates animated slides",
      description: "Each slide is coded as a React component with smooth animations."
    },
    {
      icon: <Play className="w-6 h-6 text-orange-400" />,
      title: "Edit and preview",
      description: "Fine-tune the content or code and present in full-screen mode."
    }
  ];

  return (
    <div className="h-full overflow-y-auto bg-base">
      {/* Hero Section */}
      <section className="relative pt-20 pb-32 px-6">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-[120px]" />
        </div>

        <div className="max-w-6xl mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-medium mb-6">
              <Sparkles className="w-4 h-4" />
              Powered by OpenRouter
            </span>
            <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-8 bg-gradient-to-r from-primary via-blue-500 to-secondary bg-clip-text text-transparent">
              Forge Stunning Presentations <br /> with AI Precision
            </h1>
            <p className="text-xl text-secondary mb-10 max-w-2xl mx-auto leading-relaxed">
              The only presentation builder that uses a multi-model pipeline to plan, code, review, and fix your slides automatically.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => navigate('/chat')}
                className="group relative px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-lg transition-all flex items-center gap-2 overflow-hidden shadow-lg shadow-blue-600/25"
              >
                <span>Start Building</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                onClick={() => navigate('/settings')}
                className="px-8 py-4 bg-surface border border-subtle hover:bg-elevated text-primary rounded-xl font-semibold text-lg transition-all"
              >
                Configure Models
              </button>
            </div>
          </motion.div>

          {/* Feature Grid */}
          <div className="mt-32 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 + 0.5 }}
                className="p-8 rounded-2xl bg-surface/50 border border-subtle hover:border-default transition-colors text-left"
              >
                <div className="w-12 h-12 rounded-lg bg-elevated flex items-center justify-center mb-6">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-semibold mb-3 text-primary">{feature.title}</h3>
                <p className="text-secondary leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Landing;
