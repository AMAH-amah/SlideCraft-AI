import { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import React from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { motion, AnimatePresence, useAnimation, useInView, useScroll, useTransform } from 'framer-motion';
import * as LucideIcons from 'lucide-react';
// @ts-ignore
import * as Babel from '@babel/standalone';

interface LivePreviewProps {
  code: string;
}

const SLIDE_W = 1280;
const SLIDE_H = 720;

function extractComponentName(code: string): string {
  const patterns = [
    /export\s+default\s+function\s+([A-Z][a-zA-Z0-9_]*)/,
    /export\s+default\s+(?:const\s+)?([A-Z][a-zA-Z0-9_]*)/,
    /(?:const|let|var)\s+([A-Z][a-zA-Z0-9_]*)\s*=\s*(?:\(|function)/,
    /function\s+([A-Z][a-zA-Z0-9_]*)\s*\(/,
  ];
  for (const pattern of patterns) {
    const m = code.match(pattern);
    if (m) return m[1];
  }
  return 'SlideComponent';
}

// Pre-compute lucide icon names and values once, outside the component
const lucideKeys = Object.keys(LucideIcons).filter(k => k !== 'default' && k !== 'createReactComponent');
const lucideVals = lucideKeys.map(k => (LucideIcons as Record<string, unknown>)[k]);

export default function LivePreview({ code }: LivePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const reactRootRef = useRef<Root | null>(null);
  const [scale, setScale] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // Resize observer for scale-to-fit
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const scaleX = el.clientWidth / SLIDE_W;
      const scaleY = el.clientHeight / SLIDE_H;
      setScale(Math.min(scaleX, scaleY));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compile and render the component
  useEffect(() => {
    if (!code || !mountRef.current) return;

    const mountNode = mountRef.current;

    try {
      let src = code;

      // 1. Strip markdown fences
      src = src.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '');

      // 2. Fix h-screen → h-full
      src = src.replace(/\bh-screen\b/g, 'h-full');
      src = src.replace(/\bmin-h-screen\b/g, 'min-h-full');

      // 3. Extract component name BEFORE stripping imports
      const componentName = extractComponentName(src);

      // 4. Strip imports — line-by-line only (fixed: no multi-line greedy match)
      src = src.replace(/^import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, '');
      src = src.replace(/^import\s+['"][^'"]+['"];?\s*$/gm, '');

      // 5. Strip export keywords
      src = src.replace(/\bexport\s+default\s+(?=function\b|class\b)/g, '');
      src = src.replace(/^export\s+default\s+\w+;?\s*$/gm, '');
      src = src.replace(/\bexport\s+(?=const\b|let\b|var\b|function\b|class\b)/g, '');

      // 6. Compile JSX → JS
      const compiled = Babel.transform(src, {
        presets: ['react'],
        filename: 'slide.tsx',
      }).code!;

      // 7. Build function with all deps injected as local vars
      const factory = new Function(
        'React', 'Fragment',
        'useState', 'useEffect', 'useRef', 'useMemo', 'useCallback',
        'useContext', 'useReducer', 'useLayoutEffect', 'useId',
        'motion', 'AnimatePresence', 'useAnimation', 'useInView', 'useScroll', 'useTransform',
        ...lucideKeys,
        `
${compiled}

return typeof ${componentName} !== 'undefined' ? ${componentName} : null;
        `
      );

      const SlideComponent = factory(
        React, React.Fragment,
        React.useState, React.useEffect, React.useRef, React.useMemo, React.useCallback,
        React.useContext, React.useReducer, React.useLayoutEffect, React.useId,
        motion, AnimatePresence, useAnimation, useInView, useScroll, useTransform,
        ...lucideVals,
      );

      if (!SlideComponent) {
        throw new Error(`Could not find component "${componentName}" in the generated code.`);
      }

      // 8. Clean unmount old root, create new one, render
      if (reactRootRef.current) {
        reactRootRef.current.unmount();
        reactRootRef.current = null;
      }
      // Clear any leftover DOM from error or previous render
      mountNode.innerHTML = '';

      reactRootRef.current = createRoot(mountNode);
      reactRootRef.current.render(React.createElement(SlideComponent));
      setError(null);

    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error('LivePreview render error:', msg);
      setError(msg);

      // Clean up and show error in the mount node
      if (reactRootRef.current) {
        try { reactRootRef.current.unmount(); } catch { /* ignore */ }
        reactRootRef.current = null;
      }
      mountNode.innerHTML = '';

      reactRootRef.current = createRoot(mountNode);
      reactRootRef.current.render(
        React.createElement('div', {
          style: {
            color: '#ef4444',
            padding: 24,
            fontFamily: 'monospace',
            whiteSpace: 'pre-wrap',
            fontSize: 12,
            background: 'rgba(0,0,0,0.6)',
            borderRadius: 8,
            border: '1px solid rgba(239,68,68,0.3)',
            margin: 24,
            maxHeight: '100%',
            overflow: 'auto',
          }
        }, `⚠ Render Error\n\n${msg}`)
      );
    }
  }, [code]);

  // Final cleanup on unmount
  useEffect(() => {
    return () => {
      if (reactRootRef.current) {
        try { reactRootRef.current.unmount(); } catch { /* ignore */ }
        reactRootRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full overflow-hidden rounded-2xl flex items-center justify-center bg-[#0a0f1d]"
    >
      {/* Loading skeleton - visible until component renders */}
      {!code && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3/4 max-w-xl space-y-4 animate-pulse">
            <div className="h-8 skeleton rounded-lg w-2/3" />
            <div className="h-4 skeleton rounded w-full" />
            <div className="h-4 skeleton rounded w-5/6" />
            <div className="h-4 skeleton rounded w-4/6" />
          </div>
        </div>
      )}
      <div
        style={{
          width: SLIDE_W,
          height: SLIDE_H,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          flexShrink: 0,
          overflow: 'hidden',
          borderRadius: '0.5rem',
          position: 'relative',
        }}
        ref={mountRef}
      />
    </div>
  );
}
