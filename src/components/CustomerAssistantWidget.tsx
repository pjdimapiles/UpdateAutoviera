import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { COUNTRIES_LIST, formatConvertedPrice } from '../data/initialData';
import {
  AssistantChatMessage,
  BotChallengeProof,
  CurrencyCode,
  CustomerLead,
  VehicleListing,
} from '../types/marketplace';
import { getEffectivePriceUsd } from '../utils/compareVehicles';
import { AntiBotCheck } from './AntiBotCheck';

interface CustomerAssistantWidgetProps {
  siteName: string;
  vehicles: VehicleListing[];
  activeVehicle: VehicleListing | null;
  compareVehicleIds: string[];
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  liftForCompareBar: boolean;
  externalOpenSignal?: number;
  humanPassToken?: string | null;
  formAntiBotEnabled?: boolean;
  onHumanPassAcquired?: (token: string) => void;
  onSelectVehicle: (vehicle: VehicleListing) => void;
  onToggleCompare: (vehicle: VehicleListing) => void;
}

const STARTER_PROMPTS = [
  'Which car has the lowest mileage right now?',
  'Show me the best discounted deals in USD.',
  'I want an SUV or truck — what do you recommend?',
  'I would like a specialist to contact me.',
];

export const CustomerAssistantWidget: React.FC<CustomerAssistantWidgetProps> = ({
  siteName,
  vehicles,
  activeVehicle,
  compareVehicleIds,
  buyerCurrency,
  exchangeRates,
  liftForCompareBar,
  externalOpenSignal = 0,
  humanPassToken = null,
  formAntiBotEnabled = true,
  onHumanPassAcquired,
  onSelectVehicle,
  onToggleCompare,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<'chat' | 'lead'>('chat');
  const [messages, setMessages] = useState<AssistantChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: `Welcome to ${siteName}. Tell me what vehicle, mileage, or budget you're looking for, or share your contact details and our team will reach out right away.`,
      createdAt: new Date().toISOString(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [capturedLeadNotice, setCapturedLeadNotice] = useState<CustomerLead | null>(null);
  const [localHumanPass, setLocalHumanPass] = useState<string | null>(humanPassToken);
  const [chatBotProof, setChatBotProof] = useState<BotChallengeProof | null>(null);
  const [chatBotResetKey, setChatBotResetKey] = useState(0);
  const [verifyingChatHuman, setVerifyingChatHuman] = useState(false);

  // Explicit quick lead capture form state
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadVehicle, setLeadVehicle] = useState('');
  const [leadBudget, setLeadBudget] = useState('');
  const [leadCountry, setLeadCountry] = useState('United States');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [submittedLead, setSubmittedLead] = useState<CustomerLead | null>(null);
  const [leadBotProof, setLeadBotProof] = useState<BotChallengeProof | null>(null);
  const [leadBotResetKey, setLeadBotResetKey] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (humanPassToken) setLocalHumanPass(humanPassToken);
  }, [humanPassToken]);

  useEffect(() => {
    if (externalOpenSignal > 0) {
      setIsOpen(true);
    }
  }, [externalOpenSignal]);

  useEffect(() => {
    if (activeVehicle) {
      setLeadVehicle(activeVehicle.title);
    }
  }, [activeVehicle]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, mode]);

  const unlockChatWithHumanPass = async (): Promise<string | null> => {
    if (localHumanPass) return localHumanPass;
    if (!chatBotProof) {
      setChatError('Complete the quick Anti-Bot check below to start chatting.');
      return null;
    }
    setVerifyingChatHuman(true);
    try {
      const res = await fetch('/api/security/verify-human', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botProof: chatBotProof }),
      });
      const data = (await res.json()) as { humanPassToken?: string; error?: string };
      if (!res.ok || !data.humanPassToken) {
        setChatError(data.error || 'Verification check failed. Please try again.');
        setChatBotResetKey((k) => k + 1);
        return null;
      }
      setLocalHumanPass(data.humanPassToken);
      onHumanPassAcquired?.(data.humanPassToken);
      return data.humanPassToken;
    } catch {
      setChatError('Network error during human verification.');
      return null;
    } finally {
      setVerifyingChatHuman(false);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? inputText).trim();
    if (!trimmed || sending || verifyingChatHuman) return;

    setChatError('');
    let passToken: string | null = localHumanPass;
    if (formAntiBotEnabled) {
      passToken = await unlockChatWithHumanPass();
      if (!passToken) return;
    }

    const userMsg: AssistantChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInputText('');
    setSending(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          activeVehicleId: activeVehicle?.id,
          compareVehicleIds,
          humanPassToken: passToken,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        recommendedVehicleIds?: string[];
        capturedLead?: CustomerLead | null;
        code?: string;
        error?: string;
      };

      if (!res.ok) {
        if (data.code === 'HUMAN_VERIFICATION_REQUIRED') {
          setLocalHumanPass(null);
          setChatBotResetKey((k) => k + 1);
        }
        setChatError(data.error || 'Could not reach AI concierge.');
        return;
      }

      if (data.capturedLead) {
        setCapturedLeadNotice(data.capturedLead);
      }

      const assistantMsg: AssistantChatMessage = {
        id: `ast-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'How can I help you compare or inspect our vehicles?',
        recommendedVehicleIds: data.recommendedVehicleIds || [],
        capturedLeadId: data.capturedLead?.id,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setChatError('Network error communicating with AI assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmitDirectLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError('');
    if (formAntiBotEnabled && !leadBotProof) {
      setLeadError('Please complete the Anti-Bot human check before sending your inquiry.');
      return;
    }
    setLeadSubmitting(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: leadName,
          customerEmail: leadEmail,
          customerPhone: leadPhone,
          preferredVehicle: leadVehicle || activeVehicle?.title || 'General Vehicle Inquiry',
          vehicleId: activeVehicle?.id,
          budgetUsd: leadBudget ? Number(leadBudget) : undefined,
          country: leadCountry,
          notes: leadNotes,
          source: 'lead-form',
          botProof: leadBotProof,
        }),
      });
      const data = (await res.json()) as { lead?: CustomerLead; error?: string };
      setLeadBotResetKey((k) => k + 1);
      if (!res.ok || !data.lead) {
        setLeadError(data.error || 'Please check your contact details and try again.');
        return;
      }
      setSubmittedLead(data.lead);
      setLeadName('');
      setLeadEmail('');
      setLeadPhone('');
      setLeadBudget('');
      setLeadNotes('');
    } catch {
      setLeadError('Network error sending inquiry.');
      setLeadBotResetKey((k) => k + 1);
    } finally {
      setLeadSubmitting(false);
    }
  };

  const bottomOffsetClass = liftForCompareBar ? 'bottom-24 sm:bottom-20' : 'bottom-5';

  return (
    <>
      {/* Floating Concierge Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Customer Concierge"
          className={`fixed right-4 sm:right-6 ${bottomOffsetClass} z-40 inline-flex items-center gap-2.5 px-4 py-3 text-sm font-medium shadow-xl cursor-pointer transition-transform hover:scale-[1.02]`}
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-fg)',
            borderRadius: '999px',
          }}
        >
          <Sparkles className="h-4 w-4" />
          <span>AI Concierge & Lead Help</span>
        </button>
      )}

      {/* Assistant Drawer / Widget */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="AI Customer Concierge"
          className={`fixed right-3 sm:right-6 ${bottomOffsetClass} z-50 flex w-[calc(100vw-24px)] sm:w-[410px] max-h-[78vh] flex-col overflow-hidden border shadow-2xl`}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between gap-3 border-b px-4 py-3"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Bot className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-sm leading-tight truncate">
                  {siteName} Concierge
                </p>
                <p className="text-[11px] opacity-85 truncate">
                  Vehicle advisor & specialist lead desk
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI Concierge"
              className="p-1 rounded hover:bg-white/15 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div
            className="grid grid-cols-2 border-b text-xs font-medium"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
            }}
          >
            <button
              type="button"
              onClick={() => setMode('chat')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 cursor-pointer border-b-2 transition-colors"
              style={{
                borderColor: mode === 'chat' ? 'var(--accent)' : 'transparent',
                color: mode === 'chat' ? 'var(--text-primary)' : 'var(--text-muted)',
                backgroundColor: mode === 'chat' ? 'var(--bg-surface)' : 'transparent',
              }}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('lead')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 cursor-pointer border-b-2 transition-colors"
              style={{
                borderColor: mode === 'lead' ? 'var(--accent)' : 'transparent',
                color: mode === 'lead' ? 'var(--text-primary)' : 'var(--text-muted)',
                backgroundColor: mode === 'lead' ? 'var(--bg-surface)' : 'transparent',
              }}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Send Lead / Callback</span>
            </button>
          </div>

          {mode === 'chat' ? (
            <>
              {/* Conversation Stream */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              >
                {messages.map((msg) => {
                  const matchedCars = (msg.recommendedVehicleIds || [])
                    .map((id) => vehicles.find((v) => v.id === id))
                    .filter((v): v is VehicleListing => Boolean(v));

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      } space-y-2`}
                    >
                      <div
                        className="max-w-[88%] px-3.5 py-2.5 text-xs leading-relaxed border"
                        style={{
                          backgroundColor:
                            msg.role === 'user' ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            msg.role === 'user' ? 'var(--accent-fg)' : 'var(--text-primary)',
                          borderColor:
                            msg.role === 'user' ? 'transparent' : 'var(--border-color)',
                          borderRadius: 'var(--radius-card)',
                        }}
                      >
                        {msg.text}
                      </div>

                      {matchedCars.length > 0 && (
                        <div className="w-full max-w-[92%] space-y-2">
                          {matchedCars.map((car) => {
                            const effUsd = getEffectivePriceUsd(car);
                            const inCompare = compareVehicleIds.includes(car.id);
                            return (
                              <div
                                key={car.id}
                                className="flex items-center justify-between gap-2.5 border p-2 text-xs"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-color)',
                                  borderRadius: 'var(--radius-btn)',
                                }}
                              >
                                <img
                                  src={car.images[0]}
                                  alt={car.title}
                                  className="h-11 w-14 shrink-0 rounded object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => onSelectVehicle(car)}
                                    className="font-semibold truncate block w-full text-left hover:underline cursor-pointer"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {car.title}
                                  </button>
                                  <p
                                    className="text-[11px] tabular-nums"
                                    style={{ color: 'var(--accent)' }}
                                  >
                                    {formatConvertedPrice(effUsd, buyerCurrency, exchangeRates)} ·{' '}
                                    {car.mileage.toLocaleString()} {car.mileageUnit}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onToggleCompare(car)}
                                  className="shrink-0 inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: inCompare
                                      ? 'var(--accent)'
                                      : 'var(--bg-surface-alt)',
                                    color: inCompare
                                      ? 'var(--accent-fg)'
                                      : 'var(--text-primary)',
                                    borderColor: 'var(--border-color)',
                                    borderRadius: 'var(--radius-btn)',
                                  }}
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>{inCompare ? 'Added' : 'Compare'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {sending && (
                  <div
                    className="inline-block border px-3 py-2 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-muted)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    Searching live inventory...
                  </div>
                )}

                {capturedLeadNotice && (
                  <div className="flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 rounded">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Inquiry Sent to Marketplace Specialist
                      </p>
                      <p className="text-[11px] opacity-90">
                        Thank you, {capturedLeadNotice.customerName}! Your inquiry has been forwarded to our team.
                      </p>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-2 rounded">
                    <p className="text-amber-800 dark:text-amber-200">{chatError}</p>
                    <button
                      type="button"
                      onClick={() => setMode('lead')}
                      className="underline font-semibold cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      Open Quick Lead Form to message our team directly →
                    </button>
                  </div>
                )}

                {messages.length <= 2 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="border px-2.5 py-1 text-[11px] text-left cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-muted)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {formAntiBotEnabled && !localHumanPass && (
                <div
                  className="border-t px-3 py-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <AntiBotCheck
                    label="Verify once to chat with Concierge"
                    compact
                    resetSignal={chatBotResetKey}
                    onProofChange={setChatBotProof}
                  />
                </div>
              )}

              {/* Chat Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="border-t p-3 flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask about cars, mileage, price, or leave your contact..."
                  className="flex-1 border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
                <button
                  type="submit"
                  disabled={
                    sending ||
                    verifyingChatHuman ||
                    !inputText.trim() ||
                    (formAntiBotEnabled && !localHumanPass && !chatBotProof)
                  }
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            /* Direct Lead Capture Form */
            <div
              className="flex-1 overflow-y-auto p-4 space-y-3"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              {submittedLead ? (
                <div
                  className="border p-5 text-center space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-600" />
                  <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                    Lead Received & Dispatched
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Thank you, {submittedLead.customerName}. Your inquiry for{' '}
                    <strong>{submittedLead.preferredVehicle}</strong> has been sent to our admin specialist desk.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedLead(null)}
                    className="border px-3 py-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Send Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitDirectLead} className="space-y-3 text-xs">
                  <p style={{ color: 'var(--text-muted)' }}>
                    Leave your contact details and vehicle preferences. Our concierge team responds promptly.
                  </p>

                  <div>
                    <label className="block mb-1 font-medium">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full border px-3 py-2"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block mb-1 font-medium">Email</label>
                      <input
                        type="email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="alex@example.com"
                        className="w-full border px-3 py-2"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Phone / WhatsApp</label>
                      <input
                        type="tel"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                        placeholder="+1 555 0192"
                        className="w-full border px-3 py-2"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block mb-1 font-medium">Vehicle / Type of Interest</label>
                    <input
                      type="text"
                      value={leadVehicle}
                      onChange={(e) => setLeadVehicle(e.target.value)}
                      placeholder="e.g., 2024 Land Cruiser or Low-Mileage SUV"
                      className="w-full border px-3 py-2"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block mb-1 font-medium">Budget (USD $)</label>
                      <input
                        type="number"
                        min={0}
                        value={leadBudget}
                        onChange={(e) => setLeadBudget(e.target.value)}
                        placeholder="65000"
                        className="w-full border px-3 py-2 tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Country</label>
                      <select
                        value={leadCountry}
                        onChange={(e) => setLeadCountry(e.target.value)}
                        className="w-full border px-3 py-2"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {COUNTRIES_LIST.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block mb-1 font-medium">Notes / Questions</label>
                    <textarea
                      rows={2}
                      value={leadNotes}
                      onChange={(e) => setLeadNotes(e.target.value)}
                      placeholder="Looking for clean inspection report and export quote..."
                      className="w-full border px-3 py-2"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  {formAntiBotEnabled && (
                    <AntiBotCheck
                      label="Lead Form Anti-Bot Check"
                      compact
                      resetSignal={leadBotResetKey}
                      onProofChange={setLeadBotProof}
                    />
                  )}

                  {leadError && <p className="text-red-600">{leadError}</p>}

                  <button
                    type="submit"
                    disabled={leadSubmitting || (formAntiBotEnabled && !leadBotProof)}
                    className="w-full py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {leadSubmitting ? 'Sending Inquiry...' : 'Send My Inquiry to Specialist'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
