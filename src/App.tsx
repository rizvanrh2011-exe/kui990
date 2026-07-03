/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  History as HistoryIcon, 
  Volume2, 
  VolumeX, 
  Trash2, 
  Copy, 
  Check, 
  Info,
  Clock,
  Sun,
  Moon,
  Delete,
  Maximize2,
  Sparkles,
  Cpu,
  Keyboard,
  ChevronDown,
  ChevronUp,
  Menu,
  X,
  Layers,
  HelpCircle,
  ShieldCheck,
  Grid
} from 'lucide-react';

interface HistoryItem {
  id: string;
  expression: string;
  result: string;
  timestamp: string;
}

export default function App() {
  // Section refs for single page scrolling
  const heroRef = useRef<HTMLDivElement>(null);
  const calcRef = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLDivElement>(null);
  const faqRef = useRef<HTMLDivElement>(null);

  // State variables
  const [expression, setExpression] = useState<string>('');
  const [result, setResult] = useState<string>('');
  const [isResultComputed, setIsResultComputed] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('calc_sound');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('calc_theme');
    return saved !== null ? saved === 'dark' : true;
  });
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    const saved = localStorage.getItem('calc_history');
    return saved !== null ? JSON.parse(saved) : [];
  });
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [activeKeyPressed, setActiveKeyPressed] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const displayEndRef = useRef<HTMLDivElement>(null);

  // Helper to scroll to section
  const scrollToSection = (elementRef: React.RefObject<HTMLDivElement | null>) => {
    elementRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setMobileMenuOpen(false);
  };

  // Sync state to LocalStorage
  useEffect(() => {
    localStorage.setItem('calc_sound', JSON.stringify(soundEnabled));
  }, [soundEnabled]);

  useEffect(() => {
    localStorage.setItem('calc_theme', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    localStorage.setItem('calc_history', JSON.stringify(history));
  }, [history]);

  // Keep display scrolled to the right
  useEffect(() => {
    if (displayEndRef.current) {
      displayEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [expression]);

  // Web Audio Synthesizer for tactile feedback click
  const playClickSound = (frequency = 600, duration = 0.03) => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = 'sine';
      // High quick frequency for clean mechanical snap
      osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, audioCtx.currentTime + duration);
      
      gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      console.warn('Audio Context failed to trigger:', e);
    }
  };

  // Safe Math Evaluator
  const safeEvaluate = (expr: string): string => {
    if (!expr || expr.trim() === '') return '';
    
    // 1. Format the expression for javascript compliance
    let formatted = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/²/g, '**2');

    // Pre-process: automatic parsing for square root e.g. "√(25)"
    // If √ is followed by a number but no parentheses, wrap it: e.g. √25 -> √(25)
    formatted = formatted.replace(/√(\d+(\.\d+)?)/g, '√( $1 )');
    // Replace visual square root with Javascript Math.sqrt
    formatted = formatted.replace(/√\(/g, 'Math.sqrt(');

    // Percentages handling:
    // Simply treat percentage signs as division by 100
    // Example: "250%" -> "(250/100)"
    formatted = formatted.replace(/(\d+(\.\d+)?)%/g, '($1/100)');

    // 2. Security validation: whitelist acceptable characters
    // Valid characters: digits, basic arithmetic, math function (Math.sqrt), periods, parentheses, spaces
    const safeRegex = /^[0-9+\-*/().\s]|Math\.sqrt$/i;
    // Strip Math.sqrt from expression to check general characters
    const textToCheck = formatted.replace(/Math\.sqrt/g, '');
    if (/[^\d+\-*/().\s]/g.test(textToCheck)) {
      throw new Error('Ekspresi tidak valid');
    }

    // 3. Balance trailing brackets automatically before running to make it intuitive
    const openBrackets = (formatted.match(/\(/g) || []).length;
    const closeBrackets = (formatted.match(/\)/g) || []).length;
    if (openBrackets > closeBrackets) {
      formatted += ')'.repeat(openBrackets - closeBrackets);
    }

    // 4. Safe run using isolated Function constructor
    try {
      const computed = new Function(`return (${formatted})`)();
      if (computed === undefined || isNaN(computed) || !isFinite(computed)) {
        throw new Error('Hasil tidak terdefinisi');
      }
      
      // Keep precision under 10 decimal digits to prevent float leaks
      const rawString = computed.toString();
      if (rawString.includes('.') && rawString.split('.')[1].length > 8) {
        return Number(computed.toFixed(8)).toString();
      }
      return rawString;
    } catch {
      throw new Error('Error');
    }
  };

  // Quick live-result calculation preview
  const getLivePreview = (): string => {
    if (isResultComputed || !expression) return '';
    
    // Only attempt live preview if expression has numbers and at least one operator/function
    if (!/[\d)]+/.test(expression)) return '';
    if (!/[\+\-\*\/÷×√²%]/.test(expression)) return '';

    // Strip trailing incomplete operators/parentheses for clean live parsing
    let cleanExpr = expression.trim();
    while (cleanExpr && /[\+\-\*\/÷×]$/.test(cleanExpr)) {
      cleanExpr = cleanExpr.slice(0, -1).trim();
    }
    
    try {
      const previewVal = safeEvaluate(cleanExpr);
      if (previewVal !== 'Error' && previewVal !== cleanExpr) {
        return previewVal;
      }
    } catch {
      // Quietly ignore parsing failure during live typing
    }
    return '';
  };

  // Button actions handlers
  const handleNumber = (num: string) => {
    if (isResultComputed) {
      setExpression(num);
      setIsResultComputed(false);
    } else {
      setExpression(prev => prev + num);
    }
  };

  const handleDecimal = () => {
    if (isResultComputed) {
      setExpression('0.');
      setIsResultComputed(false);
      return;
    }

    // Get the last token / number segment
    const parts = expression.split(/[\+\-\*\/÷×\(\)]/);
    const lastPart = parts[parts.length - 1];

    if (!lastPart.includes('.')) {
      setExpression(prev => prev + (lastPart === '' ? '0.' : '.'));
    }
  };

  const handleOperator = (op: string) => {
    setIsResultComputed(false);
    
    let currentExpr = expression;
    if (isResultComputed && result && result !== 'Error') {
      currentExpr = result;
    }

    if (!currentExpr) {
      // Only permit minus sign to start negative values
      if (op === '-') {
        setExpression('-');
      }
      return;
    }

    const lastChar = currentExpr.trim().slice(-1);
    
    // If last character is already an operator, replace it!
    if (['+', '-', '×', '÷'].includes(lastChar)) {
      // Find where operator starts and substitute
      const trimmed = currentExpr.trim();
      setExpression(trimmed.slice(0, -1) + op);
    } else {
      setExpression(currentExpr + op);
    }
  };

  const handleParenthesis = (bracket: string) => {
    if (isResultComputed) {
      setExpression(bracket);
      setIsResultComputed(false);
      return;
    }

    if (bracket === '(') {
      // Implicit multiplication when clicking ( after a number
      const lastChar = expression.slice(-1);
      if (lastChar && /[\d)%]/.test(lastChar)) {
        setExpression(prev => prev + '×(');
      } else {
        setExpression(prev => prev + '(');
      }
    } else {
      // Only permit closing parenthesis if there are unmatched opens
      const opens = (expression.match(/\(/g) || []).length;
      const closes = (expression.match(/\)/g) || []).length;
      if (opens > closes) {
        setExpression(prev => prev + ')');
      }
    }
  };

  const handlePercent = () => {
    if (isResultComputed && result) {
      setExpression(result + '%');
      setIsResultComputed(false);
      return;
    }

    if (expression) {
      const lastChar = expression.slice(-1);
      if (/[\d)]/.test(lastChar)) {
        setExpression(prev => prev + '%');
      }
    }
  };

  const handleSquare = () => {
    let current = expression;
    if (isResultComputed && result) {
      current = result;
      setIsResultComputed(false);
    }

    if (current) {
      const lastChar = current.slice(-1);
      if (/[\d)]/.test(lastChar)) {
        setExpression(current + '²');
      }
    }
  };

  const handleSquareRoot = () => {
    if (isResultComputed) {
      setExpression('√(');
      setIsResultComputed(false);
      return;
    }

    const lastChar = expression.slice(-1);
    // Add implicit multiplication if clicked right after a number
    if (lastChar && /[\d)%]/.test(lastChar)) {
      setExpression(prev => prev + '×√(');
    } else {
      setExpression(prev => prev + '√(');
    }
  };

  const handleToggleSign = () => {
    let current = expression;
    if (isResultComputed && result && result !== 'Error') {
      current = result;
      setIsResultComputed(false);
    }

    if (!current) {
      setExpression('-');
      return;
    }

    // Regular expression to find the last complete number or parenthesized negative number
    const trailingNumberRegex = /(\(-?\d+(\.\d+)?\))|(\d+(\.\d+)?)$/;
    const match = current.match(trailingNumberRegex);

    if (match) {
      const matchedStr = match[0];
      const startIndex = current.length - matchedStr.length;
      const baseExpr = current.slice(0, startIndex);

      let replacement = '';
      if (matchedStr.startsWith('(-') && matchedStr.endsWith(')')) {
        // Toggle negative parenthesized back to positive number
        replacement = matchedStr.slice(2, -1);
      } else if (matchedStr.startsWith('(')) {
        replacement = `(-${matchedStr.slice(1, -1)})`;
      } else {
        // Toggle positive number to parenthesized negative
        replacement = `(-${matchedStr})`;
      }
      setExpression(baseExpr + replacement);
    } else {
      // Just toggle a negative sign at the end
      if (current.endsWith('-')) {
        setExpression(current.slice(0, -1));
      } else {
        setExpression(current + '-');
      }
    }
  };

  const handleBackspace = () => {
    if (isResultComputed) {
      setExpression('');
      setIsResultComputed(false);
      return;
    }

    if (expression.length > 0) {
      setExpression(prev => prev.slice(0, -1));
    }
  };

  const handleClear = () => {
    setExpression('');
    setResult('');
    setIsResultComputed(false);
  };

  const handleEvaluate = () => {
    if (!expression || isResultComputed) return;

    // Clean trailing incomplete operators
    let cleanExpr = expression.trim();
    while (cleanExpr && /[\+\-\*\/÷×]$/.test(cleanExpr)) {
      cleanExpr = cleanExpr.slice(0, -1).trim();
    }

    if (!cleanExpr) return;

    try {
      const val = safeEvaluate(cleanExpr);
      setResult(val);
      setIsResultComputed(true);

      // Save into calculation history logs
      if (val !== 'Error') {
        const newItem: HistoryItem = {
          id: Math.random().toString(36).substr(2, 9),
          expression: expression,
          result: val,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        };
        setHistory(prev => [newItem, ...prev].slice(0, 50)); // Cap logs at 50 records
      }
    } catch (err: any) {
      setResult('Error');
      setIsResultComputed(true);
    }
  };

  // Click handler on historical item
  const useHistoryItem = (item: HistoryItem, useAsResult: boolean) => {
    playClickSound(750, 0.05);
    if (useAsResult) {
      // Put the computed result back as current active calculation
      setExpression(item.result);
      setIsResultComputed(false);
    } else {
      // Put the complete expression back so users can edit it
      setExpression(item.expression);
      setIsResultComputed(false);
    }
  };

  const handleClearHistory = () => {
    playClickSound(400, 0.1);
    setHistory([]);
  };

  // Keyboard handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disable default scroll behavior for navigation keys
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
      }

      let simulatedKey: string | null = null;

      if (e.key >= '0' && e.key <= '9') {
        handleNumber(e.key);
        simulatedKey = e.key;
      } else if (e.key === '.') {
        handleDecimal();
        simulatedKey = '.';
      } else if (e.key === '+') {
        handleOperator('+');
        simulatedKey = '+';
      } else if (e.key === '-') {
        handleOperator('-');
        simulatedKey = '-';
      } else if (e.key === '*') {
        handleOperator('×');
        simulatedKey = '×';
      } else if (e.key === '/') {
        handleOperator('÷');
        simulatedKey = '÷';
      } else if (e.key === 'Enter' || e.key === '=') {
        handleEvaluate();
        simulatedKey = '=';
      } else if (e.key === 'Backspace') {
        handleBackspace();
        simulatedKey = '⌫';
      } else if (e.key === 'Escape') {
        handleClear();
        simulatedKey = 'C';
      } else if (e.key === '(') {
        handleParenthesis('(');
        simulatedKey = '(';
      } else if (e.key === ')') {
        handleParenthesis(')');
        simulatedKey = ')';
      } else if (e.key === '%') {
        handlePercent();
        simulatedKey = '%';
      }

      if (simulatedKey !== null) {
        setActiveKeyPressed(simulatedKey);
        playClickSound(600, 0.03);
        setTimeout(() => setActiveKeyPressed(null), 100);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [expression, isResultComputed, soundEnabled]);

  // Copy result values
  const copyToClipboard = () => {
    const textToCopy = isResultComputed ? result : getLivePreview() || expression;
    if (!textToCopy || textToCopy === 'Error') return;

    navigator.clipboard.writeText(textToCopy)
      .then(() => {
        setCopied(true);
        playClickSound(800, 0.06);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(err => {
        console.error('Failed to copy text:', err);
      });
  };

  // Style calculator keys for tactile 3D pop shadow look (Sleek Interface Theme)
  const getButtonStyles = (key: string) => {
    const isPressed = activeKeyPressed === key;
    
    // Core structural layout of buttons - h-16 height, elegant rounded-2xl
    const base = "relative h-16 rounded-2xl flex items-center justify-center text-lg select-none cursor-pointer focus:outline-hidden touch-manipulation transition-all duration-75";
    
    // Dynamic transition & keypress compression physics
    const activeStates = isPressed 
      ? "translate-y-[6px] shadow-none" 
      : "hover:-translate-y-[1px] active:translate-y-[6px] active:shadow-none";

    if (key === 'C') {
      // Sleek rose clear button
      const shadowColor = isDarkMode ? "shadow-[0_6px_0_0_#9f1239]" : "shadow-[0_6px_0_0_#e11d48]";
      return `${base} ${activeStates} ${shadowColor} bg-rose-500 hover:bg-rose-400 text-white font-bold`;
    }
    
    if (key === '=') {
      // Sleek core action brand blue
      const shadowColor = isDarkMode ? "shadow-[0_6px_0_0_#1d4ed8]" : "shadow-[0_6px_0_0_#1e40af]";
      return `${base} ${activeStates} ${shadowColor} bg-blue-600 hover:bg-blue-500 text-white text-2xl font-bold`;
    }

    if (['÷', '×', '-', '+'].includes(key)) {
      // Operators matching blue accent look from theme
      const shadowColor = isDarkMode ? "shadow-[0_6px_0_0_#1e3a8a]" : "shadow-[0_6px_0_0_#bfdbfe]";
      return `${base} ${activeStates} ${shadowColor} bg-blue-100 text-blue-600 hover:bg-blue-200 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/60 text-2xl font-bold`;
    }

    if (['⌫', '%', '(', ')', 'x²', '√', '+/-'].includes(key)) {
      // Functional utility buttons
      const shadowColor = isDarkMode ? "shadow-[0_6px_0_0_#1e293b]" : "shadow-[0_6px_0_0_#cbd5e1]";
      return `${base} ${activeStates} ${shadowColor} bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 font-bold text-lg`;
    }

    // Standard digit buttons
    const shadowColor = isDarkMode ? "shadow-[0_6px_0_0_#0f172a]" : "shadow-[0_6px_0_0_#e2e8f0]";
    return `${base} ${activeStates} ${shadowColor} bg-white text-slate-700 hover:bg-slate-50 border border-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-850 dark:border-slate-800/40 text-xl font-bold`;
  };

  const livePreview = getLivePreview();

  return (
    <div className={`min-h-screen w-full flex flex-col transition-colors duration-300 ${
      isDarkMode 
        ? 'bg-slate-950 text-slate-100' 
        : 'bg-slate-50 text-slate-800'
    }`}>
      
      {/* 1. Global Navigation Bar */}
      <nav className={`sticky top-0 z-50 w-full transition-all duration-300 border-b backdrop-blur-md ${
        isDarkMode 
          ? 'bg-slate-950/80 border-slate-900/80' 
          : 'bg-white/80 border-slate-200/60 shadow-xs'
      }`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            
            {/* Brand Logo */}
            <div 
              onClick={() => scrollToSection(heroRef)} 
              className="flex items-center gap-2 cursor-pointer select-none"
            >
              <div className="text-blue-600 dark:text-blue-400 font-black text-2xl tracking-tighter">
                CALC<span className="text-slate-400 dark:text-slate-600">PRO</span>
              </div>
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></div>
            </div>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center gap-8">
              <button 
                onClick={() => scrollToSection(heroRef)}
                className="hover:text-blue-600 dark:hover:text-blue-400 font-semibold text-sm transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Beranda
              </button>
              <button 
                onClick={() => scrollToSection(calcRef)}
                className="hover:text-blue-600 dark:hover:text-blue-400 font-semibold text-sm transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Kalkulator
              </button>
              <button 
                onClick={() => scrollToSection(featuresRef)}
                className="hover:text-blue-600 dark:hover:text-blue-400 font-semibold text-sm transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Fitur Unggulan
              </button>
              <button 
                onClick={() => scrollToSection(faqRef)}
                className="hover:text-blue-600 dark:hover:text-blue-400 font-semibold text-sm transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Tanya Jawab
              </button>
            </div>

            {/* Desktop Control Toggles (Sound, Theme, Active status) */}
            <div className="hidden sm:flex items-center gap-2">
              {/* Sound switcher */}
              <button 
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) {
                    setTimeout(() => {
                      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
                      const o = audioCtx.createOscillator();
                      const g = audioCtx.createGain();
                      o.frequency.value = 800;
                      g.gain.value = 0.05;
                      o.connect(g);
                      g.connect(audioCtx.destination);
                      o.start();
                      o.stop(audioCtx.currentTime + 0.05);
                    }, 50);
                  }
                }}
                className={`p-2 rounded-lg transition-all cursor-pointer ${
                  isDarkMode 
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-400' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
                title={soundEnabled ? 'Matikan Suara Klik' : 'Aktifkan Suara Klik'}
              >
                {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-rose-500" />}
              </button>

              {/* Theme toggle */}
              <button 
                onClick={() => {
                  setIsDarkMode(!isDarkMode);
                  playClickSound(700, 0.05);
                }}
                className={`p-2 rounded-lg transition-all cursor-pointer ${
                  isDarkMode 
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-400' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
                title="Ubah Tema"
              >
                {isDarkMode ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} />}
              </button>

              {/* Interaction Guide */}
              <button 
                onClick={() => {
                  setShowHelp(!showHelp);
                  playClickSound(700, 0.05);
                }}
                className={`p-2 rounded-lg transition-all cursor-pointer ${
                  isDarkMode 
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-400' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
                title="Petunjuk Penggunaan"
              >
                <Info size={16} />
              </button>
            </div>

            {/* Mobile Menu Toggler */}
            <div className="flex md:hidden items-center gap-2">
              <button 
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                }}
                className={`p-2 rounded-lg ${isDarkMode ? 'text-slate-400 hover:bg-slate-900' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-rose-500" />}
              </button>
              <button 
                onClick={() => {
                  setIsDarkMode(!isDarkMode);
                  playClickSound(700, 0.05);
                }}
                className={`p-2 rounded-lg ${isDarkMode ? 'text-slate-400 hover:bg-slate-900' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {isDarkMode ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} />}
              </button>
              <button 
                onClick={() => {
                  setMobileMenuOpen(!mobileMenuOpen);
                  playClickSound(600, 0.03);
                }}
                className={`p-2 rounded-lg cursor-pointer ${
                  isDarkMode ? 'text-slate-300 hover:bg-slate-900' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>

          </div>
        </div>

        {/* Mobile menu dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={`md:hidden border-t overflow-hidden transition-all ${
                isDarkMode ? 'bg-slate-950 border-slate-900' : 'bg-white border-slate-100 shadow-lg'
              }`}
            >
              <div className="px-4 pt-2 pb-4 space-y-2">
                <button 
                  onClick={() => scrollToSection(heroRef)}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Beranda
                </button>
                <button 
                  onClick={() => scrollToSection(calcRef)}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Kalkulator
                </button>
                <button 
                  onClick={() => scrollToSection(featuresRef)}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Fitur Unggulan
                </button>
                <button 
                  onClick={() => scrollToSection(faqRef)}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Tanya Jawab
                </button>
                <button 
                  onClick={() => {
                    setShowHelp(!showHelp);
                    setMobileMenuOpen(false);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-xl text-sm font-semibold text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-900 cursor-pointer"
                >
                  Petunjuk Penggunaan
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* 2. Hero Section */}
      <section 
        ref={heroRef}
        className="relative py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto flex flex-col items-center text-center overflow-hidden"
      >
        {/* Glow ambient background elements */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 bg-blue-500/10 dark:bg-blue-400/5 blur-3xl rounded-full pointer-events-none"></div>
        <div className="absolute top-1/3 left-1/3 w-64 h-64 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none"></div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative z-10 space-y-6"
        >
          {/* Badge */}
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold tracking-wide uppercase select-none ${
            isDarkMode 
              ? 'bg-blue-950/60 text-blue-400 border border-blue-900/40' 
              : 'bg-blue-50 text-blue-600 border border-blue-100'
          }`}>
            <Sparkles size={13} className="animate-spin-slow" />
            Sleek Shadow & Web Audio Synth
          </div>

          {/* Main Title */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display font-black tracking-tight leading-none text-slate-900 dark:text-white max-w-4xl mx-auto">
            Kalkulator Modern <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-500 dark:from-blue-400 dark:to-indigo-300">
              Sensasi Mekanis Nyata
            </span>
          </h1>

          {/* Subheading */}
          <p className="text-base sm:text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Rasakan kepuasan menghitung yang luar biasa. Dilengkapi feedback suara klik synthesizer alami, 
            visual tombol 3D bershadow tebal, integrasi keyboard penuh, dan riwayat kalkulasi yang interaktif.
          </p>

          {/* Call to Actions */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4">
            <button
              onClick={() => {
                playClickSound(800, 0.05);
                scrollToSection(calcRef);
              }}
              className="relative w-full sm:w-auto px-8 py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-base shadow-[0_6px_0_0_#1e40af] dark:shadow-[0_6px_0_0_#1d4ed8] active:shadow-none active:translate-y-1 transition-all duration-75 flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Grid size={18} />
              Mulai Menghitung
            </button>
            <button
              onClick={() => {
                playClickSound(600, 0.03);
                scrollToSection(featuresRef);
              }}
              className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-bold text-base transition-all flex items-center justify-center gap-2 cursor-pointer ${
                isDarkMode 
                  ? 'bg-slate-900 hover:bg-slate-850 text-slate-300 shadow-[0_6px_0_0_#0f172a]' 
                  : 'bg-white hover:bg-slate-50 text-slate-700 shadow-[0_6px_0_0_#cbd5e1] border border-slate-100'
              }`}
            >
              Pelajari Fitur
            </button>
          </div>
        </motion.div>
      </section>

      {/* 3. Main Calculator Demo Playground */}
      <section 
        ref={calcRef}
        className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full scroll-mt-20"
      >
        {/* Help Banner / Instructions if toggled */}
        <div className="mb-6 max-w-4xl mx-auto">
          <AnimatePresence>
            {showHelp && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`p-5 rounded-3xl text-xs flex gap-3.5 leading-relaxed border ${
                  isDarkMode 
                    ? 'bg-slate-900/80 border-slate-800 text-slate-300 shadow-lg' 
                    : 'bg-amber-50 border-amber-100 text-slate-700 shadow-sm'
                }`}
              >
                <div className="mt-0.5 text-amber-500 shrink-0 text-base">✨</div>
                <div className="flex-1 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-white text-sm">
                    Cara Menggunakan Kalkulator CALCPRO:
                  </p>
                  <ul className="list-disc list-inside space-y-1.5 pl-1 text-slate-600 dark:text-slate-400">
                    <li><strong>Klik & Keyboard:</strong> Tekan tombol visual 3D di layar, atau langsung ketik angka dan operator matematika dari keyboard fisik Anda.</li>
                    <li><strong>Koreksi & Hapus:</strong> Klik tombol <code className="px-1.5 py-0.5 font-mono rounded bg-slate-200/50 dark:bg-slate-800">C</code> untuk membersihkan seluruh layar, atau <code className="px-1.5 py-0.5 font-mono rounded bg-slate-200/50 dark:bg-slate-800">⌫</code> untuk menghapus satu digit terakhir.</li>
                    <li><strong>Riwayat Interaktif:</strong> Klik ekspresi matematika di daftar kanan untuk mengeditnya kembali, atau klik hasil akhir untuk menggunakannya sebagai angka awal perhitungan baru.</li>
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bento Grid layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start max-w-4xl mx-auto">
          
          {/* Left Block: Calculator */}
          <div className="lg:col-span-7 flex justify-center w-full">
            <div className={`w-full max-w-md p-8 sm:p-10 rounded-[3.5rem] transition-all duration-300 border ${
              isDarkMode 
                ? 'bg-slate-900 border-slate-800 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.6)]' 
                : 'bg-white border-white/50 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.12)]'
            }`}>
              
              {/* Display screen */}
              <div className={`relative mb-8 rounded-[2rem] p-6 flex flex-col justify-end h-32 overflow-hidden transition-all border ${
                isDarkMode 
                  ? 'bg-slate-950 border-slate-850 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]' 
                  : 'bg-slate-50 border-slate-100 shadow-[inset_0_2px_10px_rgba(0,0,0,0.05)]'
              }`}>
                
                {/* Copied toast */}
                <AnimatePresence>
                  {copied && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      className="absolute top-3 left-4 px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-semibold text-[10px] flex items-center gap-1.5 shadow-xs z-10"
                    >
                      <Check size={11} strokeWidth={3} />
                      Berhasil Disalin!
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Copy action */}
                {(expression || result) && (
                  <button 
                    onClick={copyToClipboard}
                    className="absolute top-3 right-4 p-1.5 rounded-lg bg-slate-200/50 hover:bg-slate-200 dark:bg-slate-800/40 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
                    title="Salin hasil"
                  >
                    <Copy size={13} />
                  </button>
                )}

                {/* Expressions display */}
                <div className="flex items-center justify-end overflow-x-auto whitespace-nowrap scrollbar-none mb-1">
                  <div className="flex items-center gap-1 pr-1">
                    <span className="text-slate-400 dark:text-slate-500 font-sans text-sm font-medium tracking-wide select-all">
                      {expression || '0'}
                    </span>
                    <div ref={displayEndRef} />
                  </div>
                </div>

                {/* Computed Preview & Result values */}
                <div className="flex flex-col justify-end items-end relative">
                  {livePreview && (
                    <span className="absolute -top-4 right-0 text-[10px] text-slate-400 dark:text-slate-500 font-mono tracking-wide">
                      = {livePreview}
                    </span>
                  )}
                  <span className={`text-right w-full font-sans font-bold tracking-tight select-all transition-all duration-150 ${
                    isResultComputed 
                      ? 'text-blue-600 dark:text-blue-400' 
                      : 'text-slate-800 dark:text-slate-100'
                  } ${
                    (isResultComputed ? result : expression).length > 12 
                      ? 'text-2xl md:text-3xl' 
                      : 'text-4xl md:text-5xl'
                  }`}>
                    {isResultComputed ? result : (livePreview || '0')}
                  </span>
                </div>
              </div>

              {/* Tactical 3D Keys Grid */}
              <div className="grid grid-cols-4 gap-5">
                
                {/* Row 1 */}
                <button 
                  id="key-clear"
                  onClick={() => { playClickSound(450, 0.05); handleClear(); }}
                  className={getButtonStyles('C')}
                >
                  C
                </button>
                <button 
                  id="key-paren-open"
                  onClick={() => { playClickSound(600, 0.03); handleParenthesis('('); }}
                  className={getButtonStyles('(')}
                >
                  (
                </button>
                <button 
                  id="key-paren-close"
                  onClick={() => { playClickSound(600, 0.03); handleParenthesis(')'); }}
                  className={getButtonStyles(')')}
                >
                  )
                </button>
                <button 
                  id="key-backspace"
                  onClick={() => { playClickSound(500, 0.03); handleBackspace(); }}
                  className={getButtonStyles('⌫')}
                >
                  <Delete size={20} />
                </button>

                {/* Row 2 */}
                <button 
                  id="key-square"
                  onClick={() => { playClickSound(650, 0.03); handleSquare(); }}
                  className={getButtonStyles('x²')}
                >
                  x²
                </button>
                <button 
                  id="key-sqrt"
                  onClick={() => { playClickSound(680, 0.03); handleSquareRoot(); }}
                  className={getButtonStyles('√')}
                >
                  √
                </button>
                <button 
                  id="key-percent"
                  onClick={() => { playClickSound(620, 0.03); handlePercent(); }}
                  className={getButtonStyles('%')}
                >
                  %
                </button>
                <button 
                  id="key-divide"
                  onClick={() => { playClickSound(700, 0.03); handleOperator('÷'); }}
                  className={getButtonStyles('÷')}
                >
                  ÷
                </button>

                {/* Row 3 */}
                <button 
                  id="key-7"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('7'); }}
                  className={getButtonStyles('7')}
                >
                  7
                </button>
                <button 
                  id="key-8"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('8'); }}
                  className={getButtonStyles('8')}
                >
                  8
                </button>
                <button 
                  id="key-9"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('9'); }}
                  className={getButtonStyles('9')}
                >
                  9
                </button>
                <button 
                  id="key-multiply"
                  onClick={() => { playClickSound(700, 0.03); handleOperator('×'); }}
                  className={getButtonStyles('×')}
                >
                  ×
                </button>

                {/* Row 4 */}
                <button 
                  id="key-4"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('4'); }}
                  className={getButtonStyles('4')}
                >
                  4
                </button>
                <button 
                  id="key-5"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('5'); }}
                  className={getButtonStyles('5')}
                >
                  5
                </button>
                <button 
                  id="key-6"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('6'); }}
                  className={getButtonStyles('6')}
                >
                  6
                </button>
                <button 
                  id="key-subtract"
                  onClick={() => { playClickSound(700, 0.03); handleOperator('-'); }}
                  className={getButtonStyles('-')}
                >
                  -
                </button>

                {/* Row 5 */}
                <button 
                  id="key-1"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('1'); }}
                  className={getButtonStyles('1')}
                >
                  1
                </button>
                <button 
                  id="key-2"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('2'); }}
                  className={getButtonStyles('2')}
                >
                  2
                </button>
                <button 
                  id="key-3"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('3'); }}
                  className={getButtonStyles('3')}
                >
                  3
                </button>
                <button 
                  id="key-add"
                  onClick={() => { playClickSound(700, 0.03); handleOperator('+'); }}
                  className={getButtonStyles('+')}
                >
                  +
                </button>

                {/* Row 6 */}
                <button 
                  id="key-negate"
                  onClick={() => { playClickSound(580, 0.03); handleToggleSign(); }}
                  className={getButtonStyles('+/-')}
                >
                  +/-
                </button>
                <button 
                  id="key-0"
                  onClick={() => { playClickSound(550, 0.03); handleNumber('0'); }}
                  className={getButtonStyles('0')}
                >
                  0
                </button>
                <button 
                  id="key-decimal"
                  onClick={() => { playClickSound(580, 0.03); handleDecimal(); }}
                  className={getButtonStyles('.')}
                >
                  .
                </button>
                <button 
                  id="key-evaluate"
                  onClick={() => { playClickSound(800, 0.05); handleEvaluate(); }}
                  className={getButtonStyles('=')}
                >
                  =
                </button>

              </div>
            </div>
          </div>

          {/* Right Block: Live Calculation Logs */}
          <div className="lg:col-span-5 h-full w-full">
            <div className={`p-8 rounded-[3rem] border h-[480px] lg:h-[550px] flex flex-col justify-between transition-all duration-300 ${
              isDarkMode 
                ? 'bg-slate-900 border-slate-800/80 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]' 
                : 'bg-white border-white/50 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.12)]'
            }`}>
              <div>
                {/* Log Header */}
                <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <HistoryIcon size={18} className="text-blue-500" />
                    <h3 className="font-sans font-bold text-sm text-slate-800 dark:text-slate-100">Riwayat Perhitungan</h3>
                  </div>
                  {history.length > 0 && (
                    <button 
                      onClick={handleClearHistory}
                      className="text-[10px] flex items-center gap-1 font-bold text-rose-500 hover:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 rounded-lg transition-all cursor-pointer"
                    >
                      <Trash2 size={11} />
                      Hapus
                    </button>
                  )}
                </div>

                {/* Logs quick tips */}
                {history.length > 0 && (
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-normal mb-3">
                    💡 Klik <span className="font-semibold text-slate-600 dark:text-slate-300">Rumus</span> untuk mengedit kembali, atau klik <span className="font-semibold text-slate-600 dark:text-slate-300">Hasil</span> untuk memakainya kembali.
                  </p>
                )}

                {/* Logs scrolling area */}
                <div className="overflow-y-auto max-h-[300px] lg:max-h-[370px] pr-1 space-y-3 scrollbar-thin scrollbar-thumb-slate-250 dark:scrollbar-thumb-slate-800">
                  <AnimatePresence initial={false}>
                    {history.length === 0 ? (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-center py-16 text-slate-400 dark:text-slate-600 space-y-2"
                      >
                        <Clock size={28} className="mx-auto text-slate-350 dark:text-slate-800" strokeWidth={1.5} />
                        <p className="text-xs font-medium">Belum ada riwayat aktivitas</p>
                      </motion.div>
                    ) : (
                      history.map((item) => (
                        <motion.div 
                          key={item.id}
                          initial={{ opacity: 0, height: 0, y: -10 }}
                          animate={{ opacity: 1, height: 'auto', y: 0 }}
                          exit={{ opacity: 0, height: 0 }}
                          className={`p-3.5 rounded-2xl border flex flex-col items-end gap-1 transition-all ${
                            isDarkMode 
                              ? 'bg-slate-950/40 border-slate-850/60 hover:bg-slate-950/80' 
                              : 'bg-slate-50 border-slate-100 hover:bg-slate-100/60'
                          }`}
                        >
                          <div className="w-full flex justify-between items-center text-[9px] text-slate-400 font-medium">
                            <span>⏱️ {item.timestamp}</span>
                          </div>
                          
                          {/* Clickable formula */}
                          <button 
                            onClick={() => useHistoryItem(item, false)}
                            className="text-right text-xs text-slate-500 dark:text-slate-400 font-mono hover:text-blue-500 hover:underline break-all max-w-full cursor-pointer"
                            title="Gunakan rumus ini untuk diedit"
                          >
                            {item.expression}
                          </button>

                          {/* Clickable result */}
                          <button 
                            onClick={() => useHistoryItem(item, true)}
                            className="text-right text-sm font-semibold font-sans text-slate-800 dark:text-slate-100 hover:text-blue-500 dark:hover:text-blue-400 hover:scale-101 transition-all cursor-pointer"
                            title="Gunakan hasil ini untuk perhitungan baru"
                          >
                            = {item.result}
                          </button>
                        </motion.div>
                      ))
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Offline badge info */}
              <div className="pt-3 text-center text-[10px] text-slate-400 dark:text-slate-600 border-t border-slate-100 dark:border-slate-800 font-medium select-none">
                Kalkulator Offline Sederhana &bull; rizvanrh2011@gmail.com
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* 4. Product Features Grid Section */}
      <section 
        ref={featuresRef}
        className="py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full scroll-mt-20"
      >
        <div className="text-center space-y-3 mb-16">
          <h2 className="text-3xl sm:text-4xl font-display font-black text-slate-900 dark:text-white">
            Fitur Utama Unggulan
          </h2>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            Dirancang secara khusus dengan ketelitian tinggi untuk menghadirkan pengalaman mengetik yang memuaskan dan modern.
          </p>
          <div className="h-1 w-16 bg-blue-500 mx-auto rounded-full"></div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1: Sound click */}
          <div className={`p-6 rounded-[2rem] border transition-all duration-300 ${
            isDarkMode 
              ? 'bg-slate-900/60 border-slate-850 hover:border-blue-900/50 hover:bg-slate-900/80' 
              : 'bg-white border-slate-150 hover:border-blue-100 hover:bg-slate-50/60 shadow-xs'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-5">
              <Volume2 size={22} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Suara Klik Alami</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Menggunakan teknologi Web Audio API murni untuk mensintesis gelombang mekanis yang menenangkan tanpa memutar file audio luar.
            </p>
          </div>

          {/* Card 2: 3D mechanical keys */}
          <div className={`p-6 rounded-[2rem] border transition-all duration-300 ${
            isDarkMode 
              ? 'bg-slate-900/60 border-slate-850 hover:border-blue-900/50 hover:bg-slate-900/80' 
              : 'bg-white border-slate-150 hover:border-blue-100 hover:bg-slate-50/60 shadow-xs'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-5">
              <Layers size={22} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Tactile 3D Shadow</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tombol yang memiliki kedalaman bayangan tebal. Saat diklik, tombol bergerak turun ke bawah menyimulasikan tekanan saklar mekanik.
            </p>
          </div>

          {/* Card 3: Keyboard integrations */}
          <div className={`p-6 rounded-[2rem] border transition-all duration-300 ${
            isDarkMode 
              ? 'bg-slate-900/60 border-slate-850 hover:border-blue-900/50 hover:bg-slate-900/80' 
              : 'bg-white border-slate-150 hover:border-blue-100 hover:bg-slate-50/60 shadow-xs'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-5">
              <Keyboard size={22} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Dukungan Keyboard</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Ketik langsung lewat numpad atau tombol utama. Dilengkapi sistem pendeteksi input otomatis yang instan untuk kenyamanan maksimal.
            </p>
          </div>

          {/* Card 4: Persistent interactive logs */}
          <div className={`p-6 rounded-[2rem] border transition-all duration-300 ${
            isDarkMode 
              ? 'bg-slate-900/60 border-slate-850 hover:border-blue-900/50 hover:bg-slate-900/80' 
              : 'bg-white border-slate-150 hover:border-blue-100 hover:bg-slate-50/60 shadow-xs'
          }`}>
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-5">
              <HistoryIcon size={22} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Riwayat Interaktif</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Daftar riwayat perhitungan tersimpan aman secara offline. Anda bisa menggunakan hasil lama untuk rumus baru secara cepat.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Frequently Asked Questions (FAQ) Section */}
      <section 
        ref={faqRef}
        className="py-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full scroll-mt-20"
      >
        <div className="text-center space-y-3 mb-16">
          <h2 className="text-3xl sm:text-4xl font-display font-black text-slate-900 dark:text-white">
            Pertanyaan yang Sering Diajukan
          </h2>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            Temukan jawaban cepat seputar fungsionalitas, keamanan, dan teknologi di balik CALCPRO.
          </p>
          <div className="h-1 w-16 bg-blue-500 mx-auto rounded-full"></div>
        </div>

        {/* FAQ Accordions block */}
        <div className="space-y-4">
          {[
            {
              q: "Bagaimana cara kerja suara klik kalkulator ini?",
              a: "Suara klik kalkulator kami disintesis secara dinamis langsung menggunakan Web Audio API internal dari browser Anda. Ini berarti kami tidak mengunduh file suara eksternal, sehingga performa sangat ringan, respons instan tanpa lag, dan dapat bekerja secara penuh walau tanpa koneksi internet."
            },
            {
              q: "Bagaimana cara menggunakan fitur keyboard fisik?",
              a: "Sangat mudah! Cukup buka website ini dan Anda bisa langsung mengetik lewat keyboard PC/Laptop Anda. Kami mendukung angka (0-9), titik (.), operator penjumlahan (+), pengurangan (-), perkalian (*), pembagian (/), Enter atau tombol sama dengan (=) untuk melihat hasil, Backspace untuk menghapus satu karakter, dan Escape (Esc) untuk membersihkan seluruh ekspresi."
            },
            {
              q: "Apakah riwayat perhitungan tersimpan dengan aman?",
              a: "Ya, 100% aman dan privat. Semua data riwayat disimpan menggunakan LocalStorage di dalam peranti Anda sendiri. Tidak ada data angka atau aktivitas pengetikan Anda yang dikirim ke server luar, menjaga privasi finansial atau perhitungan Anda seutuhnya."
            },
            {
              q: "Apakah kalkulator ini mendukung auto-complete kurung buka?",
              a: "Benar sekali! Jika Anda lupa menulis kurung tutup sebelum menekan tombol (=) atau Enter, sistem kami secara pintar akan melengkapi kurung tutup secara otomatis di akhir rumus sehingga perhitungan tetap berhasil dievaluasi tanpa error."
            },
            {
              q: "Apakah kalkulator ini aman dari celah eksploitasi?",
              a: "Kami menerapkan sistem sanitasi dan validasi filter Regex yang sangat ketat pada setiap pengetikan. Hanya karakter numerik dan operator matematika yang valid yang diizinkan untuk diproses oleh evaluator internal kami, menjamin kalkulator ini aman dari eksploitasi kode jahat."
            }
          ].map((faq, idx) => {
            const isOpen = activeFaq === idx;
            return (
              <div 
                key={idx}
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isDarkMode 
                    ? 'bg-slate-900 border-slate-850 hover:border-slate-800' 
                    : 'bg-white border-slate-150 hover:border-slate-200 shadow-xs'
                }`}
              >
                <button
                  onClick={() => {
                    playClickSound(650, 0.04);
                    setActiveFaq(isOpen ? null : idx);
                  }}
                  className="w-full px-6 py-5 flex items-center justify-between text-left select-none cursor-pointer"
                >
                  <span className="font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100 flex gap-3 items-center">
                    <HelpCircle size={18} className="text-blue-500 shrink-0" />
                    {faq.q}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 ml-4 shrink-0">
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </span>
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="border-t border-slate-100 dark:border-slate-850/60 overflow-hidden"
                    >
                      <div className="px-6 py-5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                        {faq.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. High Fidelity Footers */}
      <footer className={`border-t py-12 px-4 sm:px-6 lg:px-8 w-full mt-auto ${
        isDarkMode 
          ? 'bg-slate-950 border-slate-900 text-slate-400' 
          : 'bg-white border-slate-200/80 text-slate-500'
      }`}>
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Left Brand */}
          <div className="flex items-center gap-2 select-none">
            <div className="text-blue-600 dark:text-blue-400 font-black text-2xl tracking-tighter">
              CALC<span className="text-slate-400 dark:text-slate-600">PRO</span>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 font-medium">
              &bull; Kalkulator Taktil Modern
            </p>
          </div>

          {/* Quick legal credit tags */}
          <div className="flex flex-wrap justify-center gap-6 text-[11px] font-medium text-slate-400 dark:text-slate-500 select-none">
            <span>Privasi Aman</span>
            <span>&bull;</span>
            <span>100% Klien Lokal</span>
            <span>&bull;</span>
            <span>Bebas Pelacak</span>
          </div>

          {/* User branding copyright */}
          <div className="text-xs text-slate-400 dark:text-slate-600 text-center md:text-right font-medium">
            &copy; {new Date().getFullYear()} CALCPRO. Dibuat dengan cinta untuk rizvanrh2011@gmail.com
          </div>
        </div>
      </footer>

      {/* Decorative tag badges pill footer (Strictly requested design tags) */}
      <div className={`py-4 flex flex-wrap justify-center gap-12 text-[10px] font-bold tracking-[0.2em] uppercase select-none border-t ${
        isDarkMode ? 'bg-slate-950/40 border-slate-900/60 text-slate-500' : 'bg-slate-50 border-slate-100 text-slate-400'
      }`}>
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
          Sleek Shadow Design
        </div>
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"></div>
          Precision Computed
        </div>
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-orange-400"></div>
          Tactile Feedback
        </div>
      </div>

    </div>
  );
}
