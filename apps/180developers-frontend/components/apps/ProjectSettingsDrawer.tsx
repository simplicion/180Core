'use client';

import React from 'react';
import {
  Settings,
  Key,
  Copy,
  Check,
  RotateCw,
  Save,
  Loader2,
  Lock,
  Globe,
  Trash2,
  ShieldAlert,
  SlidersHorizontal,
  Info,
  Download,
  ExternalLink,
} from 'lucide-react';
import { PlatformDrawer } from '@workspace/ui';
import { DeveloperAppDetail } from './types';
import { AppLogoUploader } from './AppLogoUploader';

export interface ProjectSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  app: DeveloperAppDetail;
  name: string;
  setName: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  logoUrl: string;
  setLogoUrl: (val: string) => void;
  redirectUrisInput: string;
  setRedirectUrisInput: (val: string) => void;
  allowedOriginsInput: string;
  setAllowedOriginsInput: (val: string) => void;
  onSave: (e?: React.SyntheticEvent) => void;
  saving: boolean;
  onRevokeTokens: () => void;
  isRevoking: boolean;
  onDeleteAppClick: () => void;
  copiedKey: string | null;
  copyToClipboard: (text: string, key: string) => void;
  onRotateSecretClick?: () => void;
  enablePay?: boolean;
  setEnablePay?: (val: boolean) => void;
  enableAuth?: boolean;
  setEnableAuth?: (val: boolean) => void;
  onToggleService?: (appId: string, service: 'enablePay' | 'enableAuth', enabled: boolean) => Promise<void>;
}

export function ProjectSettingsDrawer({
  isOpen,
  onClose,
  app,
  name,
  setName,
  description,
  setDescription,
  logoUrl,
  setLogoUrl,
  redirectUrisInput,
  setRedirectUrisInput,
  allowedOriginsInput,
  setAllowedOriginsInput,
  onSave,
  saving,
  onRevokeTokens,
  isRevoking,
  onDeleteAppClick,
  copiedKey,
  copyToClipboard,
  onRotateSecretClick,
  enablePay,
  setEnablePay,
  enableAuth,
  setEnableAuth,
  onToggleService,
}: ProjectSettingsDrawerProps) {
  const [internalPay, setInternalPay] = React.useState(enablePay ?? app.enablePay ?? true);
  const [internalAuth, setInternalAuth] = React.useState(enableAuth ?? Boolean(app.enableAuth));

  React.useEffect(() => {
    if (enablePay !== undefined) setInternalPay(enablePay);
    else if (app.enablePay !== undefined) setInternalPay(app.enablePay);
  }, [enablePay, app.enablePay]);

  React.useEffect(() => {
    if (enableAuth !== undefined) setInternalAuth(enableAuth);
    else if (app.enableAuth !== undefined) setInternalAuth(Boolean(app.enableAuth));
  }, [enableAuth, app.enableAuth]);

  const handleTogglePay = async () => {
    const nextVal = !internalPay;
    setInternalPay(nextVal);
    setEnablePay?.(nextVal);
    if (onToggleService && app.id) {
      await onToggleService(app.id, 'enablePay', nextVal);
    }
  };

  const handleToggleAuth = async () => {
    const nextVal = !internalAuth;
    setInternalAuth(nextVal);
    setEnableAuth?.(nextVal);
    if (onToggleService && app.id) {
      await onToggleService(app.id, 'enableAuth', nextVal);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(e);
  };

  return (
    <PlatformDrawer
      isOpen={isOpen}
      onClose={onClose}
      title="Project Settings"
      icon={Settings}
      iconColorClass="text-zinc-900 dark:text-white"
      iconBgClass="bg-zinc-100 dark:bg-zinc-800"
      maxWidthClass="max-w-xl"
      subHeader={
        <div className="px-6 py-3 text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span>Configure general project metadata, security credentials, and web origins.</span>
        </div>
      }
      footer={
        <div className="w-full flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-none text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer min-h-[40px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-5 py-2 rounded-none bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold text-xs shadow-none hover:bg-zinc-800 dark:hover:bg-zinc-100 flex items-center gap-2 cursor-pointer transition-colors min-h-[40px] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Settings</span>
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Project Credentials (Client ID & Client Secret) */}
        <div className="rounded-none border border-zinc-200 dark:border-white/10 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-white">
              <Key className="w-3.5 h-3.5 text-zinc-500" />
              <span>Project Credentials</span>
            </div>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-none bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold">
              OAuth 2.0 / OIDC
            </span>
          </div>

          <div className="space-y-3.5">
            {/* Client ID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  Project Client ID (Public Identifier)
                </label>
                <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-zinc-200/60 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold">
                  Permanent
                </span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-none bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-white/10 font-mono text-xs text-zinc-900 dark:text-white">
                <span className="flex-1 truncate">{app.clientId}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(app.clientId, 'clientId')}
                  className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1 rounded-none transition-colors cursor-pointer"
                  title="Copy Client ID"
                >
                  {copiedKey === 'clientId' || copiedKey === 'client' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Client Secret */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  Client Secret
                </label>
                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 font-medium">
                  Keep Private
                </span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-none bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-white/10 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                <span className="flex-1 truncate">
                  {app.clientSecretHint ? `••••••••••••${app.clientSecretHint}` : '••••••••••••••••'}
                </span>
                {app.clientSecretHint && onRotateSecretClick && (
                  <button
                    type="button"
                    onClick={onRotateSecretClick}
                    className="px-2.5 py-1 rounded-none bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-none"
                    title="Rotate Client Secret"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Rotate</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-start gap-1.5 pt-1 border-t border-zinc-200/50 dark:border-white/5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Use the Client ID in client-side SDKs. Keep your Client Secret private for server-to-server calls. Use Rotate to immediately issue a new secret.
            </span>
          </div>
        </div>

        {/* 2. Platform Services: Just name and toggle */}
        <div className="rounded-none border border-zinc-200 dark:border-white/10 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Platform Services
            </h3>
            <span className="text-[10px] text-zinc-400 font-mono">180 Core</span>
          </div>

          <div className="divide-y divide-zinc-200/60 dark:divide-white/5">
            {/* 180 Pay */}
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">180 Pay</span>
              <button
                type="button"
                role="switch"
                aria-checked={internalPay}
                onClick={handleTogglePay}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-none border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  internalPay ? 'bg-purple-600' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-none bg-white shadow-none ring-0 transition duration-200 ease-in-out ${
                    internalPay ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* 180 Identity */}
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-white">180 Identity</span>
              <button
                type="button"
                role="switch"
                aria-checked={internalAuth}
                onClick={handleToggleAuth}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-none border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  internalAuth ? 'bg-primary' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-none bg-white shadow-none ring-0 transition duration-200 ease-in-out ${
                    internalAuth ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Plugin: Just name, one line description, download btn, and docs btn */}
        <div className="rounded-none border border-zinc-200 dark:border-white/10 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 space-y-3">
          <div>
            <h4 className="text-xs font-bold text-zinc-900 dark:text-white">
              180 Core WordPress &amp; WooCommerce Plugin
            </h4>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Unified plugin for 1-Click Universal Identity login and 180 Pay WooCommerce gateway.
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <a
              href="/downloads/180-core.zip"
              download="180-core.zip"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-none bg-primary hover:bg-primary-subtle0 text-white font-semibold text-xs transition-all shadow-none cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .zip</span>
            </a>
            <a
              href="/docs"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-none border border-zinc-200 dark:border-white/10 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Read Docs</span>
            </a>
          </div>
        </div>

        {/* 4. Project Profile (Name, Description, Logo) */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Project Profile
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Project Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My NextGen Portal"
              className="w-full px-3.5 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary of this project and what it powers..."
              className="w-full px-3.5 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
            />
          </div>

          {/* Project Logo Upload */}
          <AppLogoUploader
            logoUrl={logoUrl}
            onChange={setLogoUrl}
            appId={app.id}
            label="Project Brand Logo"
          />
        </div>

        {/* 3. Project-Level Security & Web Configuration */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Project-Level Web & OAuth Security</span>
            </h3>
            <span className="text-[10px] text-zinc-400 font-mono">Applies to all apps</span>
          </div>

          <div className="p-3 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-[11px] text-zinc-500 dark:text-zinc-400">
            Redirect URIs and CORS Allowed Origins are validated at the project level, securing logins and payment sessions across both 180 Identity and 180 Pay.
          </div>

          {/* Redirect URIs */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              OAuth 2.0 Redirect URIs (One per line)
            </label>
            <textarea
              rows={3}
              value={redirectUrisInput}
              onChange={(e) => setRedirectUrisInput(e.target.value)}
              placeholder="https://yourapp.com/api/auth/callback&#10;http://localhost:3000/callback"
              className="w-full px-3.5 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
            />
          </div>

          {/* CORS Allowed Origins */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Allowed Web Origins (CORS)
            </label>
            <textarea
              rows={2}
              value={allowedOriginsInput}
              onChange={(e) => setAllowedOriginsInput(e.target.value)}
              placeholder="https://yourapp.com&#10;http://localhost:3000"
              className="w-full px-3.5 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
            />
          </div>
        </div>

        {/* 4. Danger Zone */}
        <div className="rounded-none border border-red-200 dark:border-red-500/20 bg-red-50/30 dark:bg-red-950/10 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h3 className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider">
              Danger Zone
            </h3>
          </div>

          <div className="divide-y divide-red-200/60 dark:divide-red-500/10 text-xs">
            {/* Revoke Tokens */}
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-zinc-900 dark:text-white">Revoke All Active Tokens</div>
                <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                  Instantly terminates all active user sessions and tokens for this project.
                </div>
              </div>
              <button
                type="button"
                onClick={onRevokeTokens}
                disabled={isRevoking}
                className="px-3 py-1.5 rounded-none bg-red-100 dark:bg-red-500/10 hover:bg-red-200 dark:hover:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/20 font-semibold cursor-pointer transition-colors text-xs shrink-0"
              >
                {isRevoking ? 'Revoking...' : 'Revoke Tokens'}
              </button>
            </div>

            {/* Delete Project */}
            <div className="pt-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-zinc-900 dark:text-white">Delete Project</div>
                <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                  Permanently deletes this project and unlinks all integrated apps.
                </div>
              </div>
              <button
                type="button"
                onClick={onDeleteAppClick}
                className="px-3.5 py-1.5 rounded-none bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer transition-colors shadow-none text-xs shrink-0 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Project</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </PlatformDrawer>
  );
}

export default ProjectSettingsDrawer;
