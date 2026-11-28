import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { BotChallengeProof } from '../types/marketplace';

interface AntiBotCheckProps {
  label?: string;
  resetSignal?: number;
  compact?: boolean;
  onProofChange: (proof: BotChallengeProof | null) => void;
}

interface ChallengeResponse {
  challengeId: string;
  prompt: string;
  expiresAt: number;
  signature: string;
}

export const AntiBotCheck: React.FC<AntiBotCheckProps> = ({
  label = 'Anti-Bot Human Verification',
  resetSignal = 0,
  compact = false,
  onProofChange,
}) => {
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null);
  const [answer, setAnswer] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchChallenge = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setAnswer('');
    onProofChange(null);
    try {
      const res = await fetch('/api/security/bot-challenge');
      if (!res.ok) throw new Error('Unable to load security check.');
      const data = (await res.json()) as ChallengeResponse;
      setChallenge(data);
      setStartedAt(Date.now());
    } catch {
      setLoadError('Security check unavailable. Click refresh to retry.');
    } finally {
      setLoading(false);
    }
  }, [onProofChange]);

  useEffect(() => {
    void fetchChallenge();
  }, [fetchChallenge, resetSignal]);

  const handleAnswerChange = (val: string) => {
    const cleaned = val.replace(/[^\d]/g, '').slice(0, 3);
    setAnswer(cleaned);
    if (challenge && cleaned.length > 0) {
      onProofChange({
        challengeId: challenge.challengeId,
        answer: cleaned,
        expiresAt: challenge.expiresAt,
        signature: challenge.signature,
        startedAt,
        honeypot,
      });
    } else {
      onProofChange(null);
    }
  };

  const handleHoneypotChange = (val: string) => {
    setHoneypot(val);
    if (challenge && answer.length > 0) {
      onProofChange({
        challengeId: challenge.challengeId,
        answer,
        expiresAt: challenge.expiresAt,
        signature: challenge.signature,
        startedAt,
        honeypot: val,
      });
    }
  };

  return (
    <div
      className={`border ${compact ? 'p-2.5' : 'p-3.5'} space-y-2`}
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        borderColor: answer.length > 0 ? 'var(--accent)' : 'var(--border-color)',
        borderRadius: 'var(--radius-btn)',
      }}
    >
      {/* Hidden honeypot input ignored by real visitors but caught if bots autofill every field */}
      <div className="sr-only" aria-hidden="true">
        <label>
          Leave this website field blank
          <input
            type="text"
            name="website_hp_field"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => handleHoneypotChange(e.target.value)}
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{label}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchChallenge()}
          aria-label="Refresh security challenge"
          className="inline-flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <RefreshCw className="h-3 w-3" />
          <span>New check</span>
        </button>
      </div>

      {loadError ? (
        <p className="text-xs text-red-600">{loadError}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
            {loading || !challenge ? 'Loading human check...' : challenge.prompt}
          </span>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d*"
            required
            disabled={loading || !challenge}
            value={answer}
            onChange={(e) => handleAnswerChange(e.target.value)}
            placeholder="Answer"
            aria-label="Anti-bot verification answer"
            className="w-24 border px-2.5 py-1.5 text-xs font-mono tabular-nums"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          />
        </div>
      )}
    </div>
  );
};
