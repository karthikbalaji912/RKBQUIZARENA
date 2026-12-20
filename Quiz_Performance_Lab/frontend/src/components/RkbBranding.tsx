import React from 'react';
import { ExternalLink, Globe, Linkedin } from 'lucide-react';

export const RkbMonogram: React.FC<{ size?: 'sm' | 'lg' }> = ({ size = 'sm' }) => (
  <span
    className={`inline-flex items-center gap-2 rounded-xl border border-cyan-400/25 bg-[#090B18] ${
      size === 'lg' ? 'px-3 py-1.5 text-sm' : 'px-2 py-1 text-xs'
    } font-display font-bold tracking-wider shadow-[0_0_16px_rgba(0,245,255,0.16)]`}
  >
    <img
      src="/RKB.png"
      alt="RKB Monogram"
      className={`${
        size === 'lg' ? 'h-9 w-9 sm:h-10 sm:w-10' : 'h-5 w-5'
      } shrink-0 object-contain drop-shadow-[0_0_10px_rgba(0,245,255,0.4)] transition-transform duration-200 hover:scale-105`}
    />
    <span>
      <span className="text-orange-500">R</span>
      <span className="text-cyan-400">KB</span>
    </span>
  </span>
);

export const SiteFooter: React.FC = () => (
  <footer className="border-t border-white/10 bg-[#060814]/95 py-5 backdrop-blur-xl">
    <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
      <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
        <RkbMonogram size="lg" />
        <div>
          <p className="font-semibold text-slate-200">
            Designed &amp; Engineered by <span className="text-orange-400">Karthik</span>{' '}
            <span className="text-cyan-300">Balaji R</span>
          </p>
          <p className="text-[11px] text-slate-400">
            AI &amp; Data Science Engineer &bull; &copy; 2026 Karthik Balaji R. All Rights Reserved.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a
          href="https://karthikbalaji.netlify.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-400 hover:bg-orange-500/20 hover:text-orange-200"
        >
          <Globe className="h-3.5 w-3.5" />
          Portfolio
          <ExternalLink className="h-3 w-3 opacity-75" />
        </a>

        <a
          href="https://www.linkedin.com/in/karthik-balaji-r-405b84378/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-200"
        >
          <Linkedin className="h-3.5 w-3.5" />
          LinkedIn
          <ExternalLink className="h-3 w-3 opacity-75" />
        </a>
      </div>
    </div>
  </footer>
);
