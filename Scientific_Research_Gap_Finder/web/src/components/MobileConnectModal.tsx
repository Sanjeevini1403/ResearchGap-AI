import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Smartphone, Wifi, X } from 'lucide-react';
import { api } from '../api';

interface Props {
  open: boolean;
  onClose: () => void;
  dark: boolean;
}

export const MobileConnectModal: React.FC<Props> = ({ open, onClose, dark }) => {
  const [info, setInfo] = useState<{ lan_ip: string; api_url: string; ws_url: string; active_ws_clients: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      api.networkInfo().then(setInfo).catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const copyUrl = () => {
    if (!info) return;
    navigator.clipboard.writeText(info.api_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
          dark ? 'border-white/15 bg-[#0c121e] text-slate-100' : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Connect Mobile Companion App</h3>
              <p className="text-xs text-slate-400">Real-time WebSocket sync via Expo React Native</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center py-4 bg-white rounded-2xl mb-4">
          {info ? (
            <QRCodeSVG value={info.api_url} size={172} level="M" />
          ) : (
            <div className="w-[172px] h-[172px] flex items-center justify-center text-slate-500 text-xs">
              Detecting LAN IP…
            </div>
          )}
        </div>

        {info && (
          <div className="space-y-3">
            <div
              className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-mono ${
                dark ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <span className="truncate">{info.api_url}</span>
              <button
                onClick={copyUrl}
                className="ml-2 inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                Same Wi-Fi required for physical phone
              </span>
              <span>{info.active_ws_clients} live client(s)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Run <code className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300">npx expo start</code> inside{' '}
              <code className="px-1 py-0.5 rounded bg-white/5">mobile/</code>, open on Android/iOS, and paste this Server URL in Settings.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
