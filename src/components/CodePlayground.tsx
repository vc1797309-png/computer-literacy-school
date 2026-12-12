import { useRef, useState } from 'react';
import { Check, Copy, Play, RotateCcw, Square } from 'lucide-react';

function makeSandboxDocument(code: string) {
  const safeCode = JSON.stringify(code).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>body{margin:0;background:#10201e;color:#d8e6d8;font:14px/1.55 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:12px}</style></head><body><pre id="result">Пример готов к запуску.</pre><script>
const output=document.getElementById("result");
const lines=[];
const text=(value)=>{try{return typeof value==="string"?value:JSON.stringify(value)}catch{return String(value)}};
const logger={log:(...args)=>lines.push(args.map(text).join(" ")),info:(...args)=>lines.push(args.map(text).join(" ")),warn:(...args)=>lines.push("Предупреждение: "+args.map(text).join(" ")),error:(...args)=>lines.push("Ошибка: "+args.map(text).join(" "))};
window.onerror=(message)=>{lines.push("Ошибка: "+String(message));output.textContent=lines.join("\\n")};
try{const code=${safeCode};new Function("console",code)(logger);output.textContent=lines.length?lines.join("\\n"):"Код выполнен. Ничего не выведено."; }catch(error){output.textContent="Ошибка: "+String(error&&error.message||error)}
</script></body></html>`;
}

export function CodePlayground({ starter }: { starter: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [code, setCode] = useState(starter);
  const [frameDocument, setFrameDocument] = useState('<!doctype html><html><body></body></html>');
  const [hasRun, setHasRun] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'error' | null>(null);

  const run = () => {
    setFrameDocument(makeSandboxDocument(code));
    setHasRun(true);
  };
  const stop = () => {
    setFrameDocument('<!doctype html><html><body></body></html>');
    setHasRun(false);
  };
  const reset = () => {
    setCode(starter);
    setFrameDocument('<!doctype html><html><body></body></html>');
    setHasRun(false);
  };
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('copied');
    } catch {
      const temporary = document.createElement('textarea');
      temporary.value = code;
      temporary.setAttribute('readonly', '');
      temporary.style.position = 'fixed';
      temporary.style.opacity = '0';
      document.body.appendChild(temporary);
      temporary.select();
      const copied = document.execCommand('copy');
      temporary.remove();
      setCopyStatus(copied ? 'copied' : 'error');
    }
    window.setTimeout(() => setCopyStatus(null), 2200);
  };

  return (
    <section className="editor" aria-label="Учебный JavaScript-редактор">
      <div className="editor-head">
        <strong>Попробуйте в безопасном окне</strong>
        <span>JavaScript · локальный пример</span>
        <button type="button" className="editor-copy-button" onClick={copyCode} data-testid="button-copy-code">
          {copyStatus === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {copyStatus === 'copied' ? 'Скопировано' : copyStatus === 'error' ? 'Не удалось' : 'Копировать код'}
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {copyStatus === 'copied' ? 'Код скопирован' : copyStatus === 'error' ? 'Не удалось скопировать код' : ''}
        </span>
      </div>
      <label htmlFor="lesson-code" className="sr-only">Текст программы JavaScript</label>
      <textarea id="lesson-code" data-testid="input-code-editor" spellCheck={false} value={code} onChange={(event) => setCode(event.target.value)} />
      <div className="editor-actions">
        <button type="button" onClick={run} data-testid="button-run-code"><Play size={15} aria-hidden="true" /> Запустить</button>
        <button type="button" className="secondary" onClick={stop} data-testid="button-stop-code"><Square size={14} aria-hidden="true" /> Остановить</button>
        <button type="button" className="secondary" onClick={reset} data-testid="button-reset-code"><RotateCcw size={14} aria-hidden="true" /> Сбросить</button>
      </div>
      <div className="output-heading">Вывод программы</div>
      <iframe
        ref={frameRef}
        title="Результат выполнения учебной программы"
        sandbox="allow-scripts"
        srcDoc={frameDocument}
        className="sandbox-output"
        data-testid="frame-code-output"
      />
      <p className="sandbox-note">Пример запускается в отдельном изолированном окне без доступа к этому сайту и сети.</p>
    </section>
  );
}
