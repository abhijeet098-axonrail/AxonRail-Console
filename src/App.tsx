import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BootScreen } from './BootScreen';

const BASE_API = ['https://', 'axon-rail-core', '.vercel.app/api/v1'].join('');
const CREATE_KEY_ENDPOINT = `${BASE_API}/create-key`;
const SETTLE_ENDPOINT = `${BASE_API}/settle`;
const LEDGER_ENDPOINT = `${BASE_API}/ledger`;

const BOTS = [
  { id: 'AXON-URL-VERIFIER', name: 'URL Verifier', price: 0.25, placeholder: 'https://github.com' },
  { id: 'AXON-HTML-SCRAPER', name: 'HTML Web Scraper', price: 1.5, placeholder: 'https://example.com' },
  { id: 'AXON-JSON-VALIDATOR', name: 'JSON Validator', price: 0.5, placeholder: '{"agent":"alpha","ok":true}' },
  { id: 'AXON-SEARCH-ORACLE', name: 'Search Oracle', price: 1.0, placeholder: 'Quantum computing' },
  { id: 'AXON-HASH-NOTARY', name: 'SHA-256 Notary', price: 0.3, placeholder: 'AxonRail-Audit-Proof' },
  { id: 'AXON-FX-ORACLE', name: 'Live FX Oracle', price: 0.4, placeholder: 'USD spot rates' },
];

type LedgerEntry = {
  tx_id: string;
  tool_id: string;
  gross_amount: number | string;
  creator_share: number | string;
  protocol_fee: number | string;
  status: string;
  created_at: string;
};

const readLS = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [devName, setDevName] = useState('');
  const [sandbox, setSandbox] = useState<any>(() => readLS('axr_client_session'));
  const [customInput, setCustomInput] = useState<string>(() => localStorage.getItem('axr_client_input') || '');
  const [lastResponse, setLastResponse] = useState<any>(() => readLS('axr_client_res'));
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [callingId, setCallingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const autoInitRef = useRef(false);

  useEffect(() => {
    if (sandbox) localStorage.setItem('axr_client_session', JSON.stringify(sandbox));
    else localStorage.removeItem('axr_client_session');
  }, [sandbox]);

  useEffect(() => {
    localStorage.setItem('axr_client_input', customInput);
  }, [customInput]);

  useEffect(() => {
    if (lastResponse) localStorage.setItem('axr_client_res', JSON.stringify(lastResponse));
    else localStorage.removeItem('axr_client_res');
  }, [lastResponse]);

  const fetchLedger = useCallback(async (apiKey: string) => {
    try {
      const res = await fetch(`${LEDGER_ENDPOINT}?api_key=${encodeURIComponent(apiKey)}`);
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.entries)) setLedger(json.entries);
    } catch {
    }
  }, []);

  useEffect(() => {
    if (sandbox?.api_key) {
      fetchLedger(sandbox.api_key);
    } else {
      setLedger([]);
    }
  }, [sandbox?.api_key, fetchLedger]);

  const provisionKey = async (name: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(CREATE_KEY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ developer_name: name }),
      });
      const json = await res.json();
      if (!res.ok) setErrorMsg(json.error || 'Failed to provision sandbox key');
      else setSandbox(json);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!sandbox && !autoInitRef.current) {
      autoInitRef.current = true;
      const guestTag = `Guest-Builder-${Math.floor(1000 + Math.random() * 9000)}`;
      provisionKey(guestTag);
    }
  }, [sandbox]);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim()) return;
    await provisionKey(devName.trim());
  };

  const runBot = async (bot: typeof BOTS[number]) => {
    if (!sandbox) return;
    if (!customInput.trim()) {
      setErrorMsg(`⚠️ Input required: Enter a URL, JSON, or text above (or click "Use sample") before running ${bot.name}. ₹0.00 deducted.`);
      return;
    }
    setCallingId(bot.id);
    setErrorMsg('');
    try {
      const res = await fetch(SETTLE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: sandbox.api_key, target_utility_agent: bot.id, input: customInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Settlement failed (₹0.00 deducted)');
      } else {
        setLastResponse(json);
        setSandbox((p: any) => ({
          ...p,
          sandbox_balance: json.billing_breakdown_inr.remaining_sandbox_balance,
          total_calls: (p?.total_calls || 0) + 1,
        }));
        fetchLedger(sandbox.api_key);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error');
    }
    setCallingId(null);
  };

  const pyCode = [
    'import requests',
    `res = requests.post("${SETTLE_ENDPOINT}", json={"api_key": "${sandbox?.api_key || 'axr_test_key'}", "target_utility_agent": "AXON-URL-VERIFIER", "input": "https://github.com"})`,
    'print(res.json())',
  ].join('\n');

  if (booting) return <BootScreen onComplete={() => setBooting(false)} />;

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 font-mono">
      <header className="border-b border-cyan-950/60 bg-slate-950/80 px-6 py-3.5 flex justify-between items-center sticky top-0 z-30 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="font-sans font-black text-white text-lg">AxonRail</span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-bold">
            UNIVERSAL AGENT WALLET
          </span>
        </div>
        <span className="text-[10px] text-cyan-400">ATOMIC POSTGRES LEDGER // v1.3</span>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-5">
        <div className="border border-emerald-500/30 bg-slate-900/70 p-5 rounded-xl">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div>
              <span className="text-[10px] text-emerald-400">ZERO BUYER SURCHARGE // DETERMINISTIC M2M SETTLEMENT</span>
              <h1 className="text-xl font-bold text-white mt-0.5">1 Sandbox Key for Every Paid MCP &amp; Agent Tool</h1>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                <a
                  href="https://glama.ai/mcp/servers/abhijeet098-axonrail/axonrail-mcp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                >
                  ✓ Listed on Glama MCP Registry
                </a>
                <a
                  href="https://github.com/abhijeet098-axonrail/axonrail-mcp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                >
                  npx github:abhijeet098-axonrail/axonrail-mcp
                </a>
              </div>
            </div>
            {sandbox && (
              <div className="bg-slate-950 border border-emerald-500/40 px-4 py-2 rounded-lg">
                <div className="text-[10px] text-slate-400">
                  {sandbox.reused_existing_wallet ? 'IP-BOUND WALLET RESTORED' : 'ACTIVE WALLET BALANCE'}
                </div>
                <div className="text-2xl font-bold text-emerald-400">₹{Number(sandbox.sandbox_balance).toFixed(2)}</div>
              </div>
            )}
          </div>

          {!sandbox ? (
            <form onSubmit={createKey} className="mt-4 flex flex-col sm:flex-row gap-2 max-w-lg">
              <input
                type="text"
                placeholder="Your Agent / Project Name (e.g., AutoGPT-Node)"
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs text-white"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-5 py-2 rounded"
              >
                {loading ? 'INITIALIZING WALLET...' : 'GET ₹500 SANDBOX KEY'}
              </button>
            </form>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="p-2.5 bg-slate-950 border border-slate-800 rounded flex flex-wrap justify-between items-center gap-2 text-xs">
                <span>
                  API KEY ({sandbox.developer_name}):{' '}
                  <code className="text-emerald-400 select-all">{sandbox.api_key}</code>
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-emerald-400 text-[10px]">SETTLED CALLS: {sandbox.total_calls}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSandbox(null);
                      setLastResponse(null);
                      setCustomInput('');
                      setErrorMsg('');
                    }}
                    className="text-[10px] text-slate-400 hover:text-white underline"
                  >
                    + CUSTOM KEY
                  </button>
                </div>
              </div>
              <input
                type="text"
                placeholder="Enter URL, JSON string, Topic, or Text (or click 'Use sample' below)"
                value={customInput}
                onChange={(e) => {
                  setCustomInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                className="w-full bg-slate-950 border border-cyan-800/60 rounded px-3 py-2 text-xs text-cyan-200 focus:outline-none focus:border-emerald-400"
              />
            </div>
          )}

          {errorMsg && (
            <div className="mt-2.5 p-2 rounded bg-rose-950/50 border border-rose-500/40 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="border border-cyan-900/60 bg-cyan-950/20 px-4 py-2.5 rounded-xl text-[11px] text-cyan-200">
          REFERENCE DEMO ENDPOINTS: Built-in tools below exercise the atomic Postgres settlement rail end-to-end. Production focus is aggregating third-party paid MCP servers under one wallet (0% buyer surcharge; 80% creator share accrued in ledger and settled weekly / ≥₹500 bulk).
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BOTS.map((bot) => (
            <div key={bot.id} className="border border-slate-800 bg-slate-900/60 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-cyan-400">{bot.id}</span>
                  <span className="text-emerald-400">₹{bot.price.toFixed(2)} / call</span>
                </div>
                <div className="text-xs text-white font-semibold mt-1">{bot.name}</div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <span className="text-[10px] text-slate-500 truncate">Sample: {bot.placeholder}</span>
                  {sandbox && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomInput(bot.placeholder);
                        setErrorMsg('');
                      }}
                      className="text-[10px] text-cyan-400 hover:underline shrink-0"
                    >
                      Use sample
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => runBot(bot)}
                disabled={!sandbox || callingId === bot.id}
                className="mt-3 w-full bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold py-1.5 rounded disabled:opacity-40"
              >
                {callingId === bot.id ? 'EXECUTING...' : sandbox ? 'RUN & SETTLE LIVE' : 'INITIALIZING...'}
              </button>
            </div>
          ))}
        </div>

        <div className="border border-slate-800 bg-slate-950 p-3.5 rounded-xl">
          <div className="flex justify-between items-center text-[10px] text-slate-400 mb-2">
            <span>IMMUTABLE POSTGRES SETTLEMENT LEDGER (PER API KEY)</span>
            {sandbox?.api_key && (
              <button
                type="button"
                onClick={() => fetchLedger(sandbox.api_key)}
                className="text-emerald-400 hover:underline"
              >
                REFRESH LEDGER ({ledger.length})
              </button>
            )}
          </div>
          {ledger.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-2">
              No settled calls recorded for this API key yet. Run any reference endpoint above to generate an atomic Postgres tx_id.
            </div>
          ) : (
            <div className="space-y-1 text-[11px] overflow-x-auto">
              <div className="grid grid-cols-6 gap-2 text-[10px] text-slate-500 border-b border-slate-800 pb-1">
                <span>TX ID</span>
                <span>TOOL</span>
                <span>GROSS</span>
                <span>CREATOR (80%)</span>
                <span>FEE (20%)</span>
                <span>STATUS</span>
              </div>
              {ledger.map((row) => (
                <div key={row.tx_id} className="grid grid-cols-6 gap-2 py-1 border-b border-slate-900 text-slate-300">
                  <span className="text-cyan-400">{row.tx_id.slice(0, 8)}...</span>
                  <span className="truncate">{row.tool_id}</span>
                  <span>₹{Number(row.gross_amount).toFixed(2)}</span>
                  <span className="text-emerald-400">₹{Number(row.creator_share).toFixed(2)}</span>
                  <span>₹{Number(row.protocol_fee).toFixed(2)}</span>
                  <span className="text-emerald-400">{row.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-slate-800 bg-slate-950 p-3.5 rounded-xl">
            <div className="flex justify-between text-[10px] text-slate-400 mb-2">
              <span>LIVE BOT EXECUTION OUTPUT (REAL JSON)</span>
              {lastResponse && <span className="text-emerald-400">REAL TIME: {lastResponse.real_execution_ms}ms</span>}
            </div>
            <pre className="text-[11px] text-cyan-300 bg-slate-900 p-3 rounded border border-slate-800 overflow-x-auto max-h-48">
              {lastResponse ? JSON.stringify(lastResponse, null, 2) : '// Auto-wallet ready! Click "Use sample" on any bot & run live'}
            </pre>
          </div>

          <div className="border border-slate-800 bg-slate-950 p-3.5 rounded-xl">
            <div className="flex justify-between text-[10px] text-slate-400 mb-2">
              <span>5-LINE PYTHON AGENT SDK</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(pyCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-emerald-400"
              >
                {copied ? 'COPIED!' : 'COPY'}
              </button>
            </div>
            <pre className="text-[11px] text-slate-300 bg-slate-900 p-3 rounded border border-slate-800 overflow-x-auto max-h-48">
              {pyCode}
            </pre>
          </div>
        </div>
      </main>
    </div>
  );
}
