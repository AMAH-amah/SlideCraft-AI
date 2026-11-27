import { useRef, useEffect, useState } from 'react';

interface LivePreviewProps {
  code: string;
  onChange?: (code: string) => void;
}

const SLIDE_W = 1280;
const SLIDE_H = 720;

export default function LivePreview({ code, onChange }: LivePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [htmlContent, setHtmlContent] = useState(code);
  const lastEmittedHtml = useRef(code);

  useEffect(() => {
    if (code !== lastEmittedHtml.current) {
      setHtmlContent(code);
      lastEmittedHtml.current = code;
    }
  }, [code]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'PITCHFORGE_UPDATE' && onChange) {
        lastEmittedHtml.current = e.data.html;
        onChange(e.data.html);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onChange]);

  // Auto-scaling logic to fit the 1280x720 aspect ratio
  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      const scaleX = clientWidth / SLIDE_W;
      const scaleY = clientHeight / SLIDE_H;
      setScale(Math.min(scaleX, scaleY, 1));
    };

    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Wrap the generated HTML code with Tailwind CSS and base styles
  const iframeHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <script src="https://cdn.tailwindcss.com"></script>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        html, body { width: 100%; height: 100%; margin: 0; padding: 0; font-family: 'Inter', sans-serif; overflow: hidden; }
        * { box-sizing: border-box; }
        /* Add basic support for animations since Framer Motion isn't available */
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fadeIn 0.8s ease-out forwards; }
        .animate-slide-up { animation: slideUp 0.8s ease-out forwards; }
        [contenteditable="true"]:focus { outline: 2px solid rgba(59, 130, 246, 0.5); outline-offset: -2px; }
      </style>
      <script>
        document.addEventListener('DOMContentLoaded', () => {
          document.body.contentEditable = "true";
          document.body.addEventListener('input', () => {
            window.parent.postMessage({ type: 'PITCHFORGE_UPDATE', html: document.body.innerHTML }, '*');
          });
          document.body.addEventListener('click', e => {
            if (e.target.tagName === 'A') e.preventDefault();
          });
        });
      </script>
    </head>
    <body>
      ${htmlContent}
    </body>
    </html>
  `;

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center bg-surface overflow-hidden relative rounded-2xl">
      <div 
        style={{
          width: SLIDE_W * scale,
          height: SLIDE_H * scale,
          position: 'relative',
          flexShrink: 0
        }}
      >
        <iframe
          title="HTML Slide Preview"
          srcDoc={iframeHtml}
          sandbox="allow-scripts allow-same-origin"
          className="absolute top-0 left-0 bg-white shadow-2xl rounded-2xl overflow-hidden"
          style={{
            width: `${SLIDE_W}px`,
            height: `${SLIDE_H}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            border: 'none',
          }}
        />
      </div>
    </div>
  );
}
