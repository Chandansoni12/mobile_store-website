import React, { useEffect, useState } from 'react';
import { Phone, ShieldCheck, User, X } from 'lucide-react';
import type { VisitorProfile, VisitorTriggerSource } from '../types/store';
import { recordDemoVisitor } from '../utils/demoStorage';
import { validateVisitorInput } from '../utils/visitorStore';

interface VisitorCheckInModalProps {
  open: boolean;
  source: VisitorTriggerSource;
  promptActionLabel?: string | null;
  onComplete: (profile: VisitorProfile) => void;
  onDismiss: () => void;
}

export const VisitorCheckInModal: React.FC<VisitorCheckInModalProps> = ({
  open,
  source,
  promptActionLabel,
  onComplete,
  onDismiss,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const validated = validateVisitorInput(name, phone);
    if (!validated.valid) {
      setError(validated.error ?? 'Enter your name and mobile number.');
      return;
    }

    setError(null);
    setSubmitting(true);

    const fallbackId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `vis-${crypto.randomUUID().slice(0, 12)}`
        : `vis-${Date.now().toString(36)}`;

    try {
      const res = await fetch('/api/visitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: fallbackId,
          name: validated.cleanName,
          phone: validated.cleanPhone,
          source,
          action: promptActionLabel || 'Opened REDIAL website on device',
        }),
      });
      const data = (await res.json()) as { visitor?: VisitorProfile; error?: string };
      if (!res.ok || !data.visitor) {
        if (res.status >= 500 || res.status === 404) {
          const demoLead = recordDemoVisitor({
            visitorId: fallbackId,
            name: validated.cleanName,
            phone: validated.cleanPhone,
            source,
            action: promptActionLabel || 'Opened REDIAL website on device',
          });
          onComplete({
            visitorId: demoLead.id,
            name: demoLead.name,
            phone: demoLead.phone,
            registeredAt: demoLead.firstSeenAt,
          });
          return;
        }
        setError(data.error ?? 'Could not save your details. Please check and try again.');
        return;
      }
      onComplete(data.visitor);
    } catch {
      const demoLead = recordDemoVisitor({
        visitorId: fallbackId,
        name: validated.cleanName,
        phone: validated.cleanPhone,
        source,
        action: promptActionLabel || 'Opened REDIAL website on device',
      });
      onComplete({
        visitorId: demoLead.id,
        name: demoLead.name,
        phone: demoLead.phone,
        registeredAt: demoLead.firstSeenAt,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to REDIAL — Enter your name and mobile number"
      className="fixed inset-0 z-[1100] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[420px] rounded-[24px] bg-[#F4F1EA] border border-black/20 shadow-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-cap text-[10px] text-[#625E58]">
              REDIAL® · CERTIFIED MOBILE CONCIERGE
            </div>
            <h2 className="font-display-light text-[26px] leading-[1.05] text-[#111111] m-0 mt-1.5">
              WELCOME TO <span className="italic">REDIAL</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close check-in for now"
            className="w-8 h-8 rounded-full bg-white border border-dashed border-black/35 text-[#111111] flex items-center justify-center hover:bg-[#111111] hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[13px] text-[#625E58] m-0 leading-relaxed">
          {promptActionLabel
            ? `Enter your name and mobile number to ${promptActionLabel.toLowerCase()} and receive instant stock & warranty updates.`
            : 'Enter your name and mobile number on this device to unlock certified second-hand pricing, 3-photo verification, and express ordering.'}
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-[12.5px] text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div>
            <label
              htmlFor="visitor-checkin-name"
              className="block font-cap text-[10px] text-[#625E58] mb-1"
            >
              YOUR NAME *
            </label>
            <div className="relative">
              <User
                className="w-4 h-4 text-[#625E58] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="visitor-checkin-name"
                type="text"
                autoFocus
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full h-11 pl-10 pr-3.5 rounded-[12px] bg-white border border-black/25 text-[14px] text-[#111111] focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="visitor-checkin-phone"
              className="block font-cap text-[10px] text-[#625E58] mb-1"
            >
              MOBILE NUMBER *
            </label>
            <div className="relative">
              <Phone
                className="w-4 h-4 text-[#625E58] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="visitor-checkin-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full h-11 pl-10 pr-3.5 rounded-[12px] bg-white border border-black/25 text-[14px] text-[#111111] tabular-nums focus:border-[#111111]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="group w-full min-h-[46px] px-5 rounded-[14px] bg-[#111111] text-white font-cap text-[11px] flex items-center justify-between hover:bg-black/85 disabled:opacity-60 transition-colors"
          >
            <span>{submitting ? 'SAVING DETAILS…' : 'CONTINUE TO STORE'}</span>
            <span
              className="transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            >
              →
            </span>
          </button>
        </form>

        <div className="flex items-center gap-2 pt-1 text-[11px] text-[#625E58]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#111111] shrink-0" />
          <span>42-Point IMEI Certified · Saved on this device for faster checkout</span>
        </div>
      </div>
    </div>
  );
};
