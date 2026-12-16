import React, { useEffect, useState } from 'react';
import { Settings as SettingsIcon, RotateCcw, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import type { SystemStatus } from '../types';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function SettingsPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [deploymentType, setDeploymentType] = useState('');
  const [model, setModel] = useState('openai/gpt-oss-120b');
  const [hindsightMode, setHindsightMode] = useState<'cloud' | 'local' | 'demo'>('demo');
  const [hindsightUrl, setHindsightUrl] = useState('https://api.hindsight.vectorize.io');
  const [userName, setUserName] = useState('Alex Rivera');
  const [userRole, setUserRole] = useState('VP of Strategic Accounts');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await api.get<{
        hindsight: SystemStatus['hindsight'];
        llm: SystemStatus['llm'];
        user?: { name: string; role: string };
        deploymentType: string;
      }>('/settings');
      setStatus({ hindsight: res.hindsight, llm: res.llm });
      setModel(res.llm.model);
      setHindsightMode(res.hindsight.mode);
      setHindsightUrl(res.hindsight.apiUrl);
      setDeploymentType(res.deploymentType);
      if (res.user) {
        setUserName(res.user.name);
        setUserRole(res.user.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await api.put<{ hindsight: SystemStatus['hindsight']; llm: SystemStatus['llm'] }>('/settings', {
        groq_model: model,
        hindsight_mode: hindsightMode,
        hindsight_api_url: hindsightUrl,
        user_name: userName,
        user_role: userRole,
      });
      setStatus({ hindsight: res.hindsight, llm: res.llm });
      setSavedMsg('Settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.post('/settings/reset-demo', {});
      setResetOpen(false);
      setSavedMsg('Demo dataset restored to its initial 5-company state.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset demo data');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure Groq LLM model preferences, Hindsight connection mode, and workspace profile.
        </p>
      </div>

      <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-4.5 h-4.5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 space-y-1">
          <div className="font-semibold">{deploymentType || 'Local / Demo Prototype'}</div>
          <p className="leading-relaxed">
            API keys (<code className="bg-amber-100 px-1 rounded">GROQ_API_KEY</code> and{' '}
            <code className="bg-amber-100 px-1 rounded">HINDSIGHT_API_KEY</code>) are managed strictly on the server via{' '}
            <code className="bg-amber-100 px-1 rounded">.env</code> and are never exposed to the browser.
          </p>
        </div>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {savedMsg}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-5 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900">AI & Hindsight Configuration</h2>
          </div>
          {status && (
            <div className="flex gap-2">
              <Badge dot variant={status.llm.configured ? 'indigo' : 'amber'}>
                LLM: {status.llm.configured ? 'Groq' : 'Demo'}
              </Badge>
              <Badge dot variant={status.hindsight.connected ? 'emerald' : 'amber'}>
                Hindsight: {status.hindsight.connected ? status.hindsight.mode : 'Demo'}
              </Badge>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Groq Model</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="openai/gpt-oss-120b">openai/gpt-oss-120b</option>
              <option value="qwen/qwen3-32b">qwen/qwen3-32b</option>
              <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hindsight Mode</label>
            <select
              value={hindsightMode}
              onChange={(e) => setHindsightMode(e.target.value as 'cloud' | 'local' | 'demo')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="demo">Demo Mode (Local SQLite Fallback)</option>
              <option value="cloud">Hindsight Cloud (requires HINDSIGHT_API_KEY)</option>
              <option value="local">Local / Open-Source Hindsight</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Hindsight API URL</label>
          <input
            type="url"
            value={hindsightUrl}
            onChange={(e) => setHindsightUrl(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">User Display Name</label>
            <input
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Role / Title</label>
            <input
              value={userRole}
              onChange={(e) => setUserRole(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 shadow-xs"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-2xs">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Demo Dataset Management</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Restore the 5-company sample dataset (Acme Technologies, NovaTech, BlueWave, Vertex, CloudSphere).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
        </button>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetDemo}
        loading={resetting}
        confirmLabel="Reset Demo Data"
        title="Reset Demo Dataset"
        description="This will replace all current customers, interactions, commitments, briefings, and local demo memories with the original 5-company demo dataset."
      />
    </div>
  );
}
