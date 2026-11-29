import React from 'react';
import { Building2, Mail, MapPin, Phone } from 'lucide-react';
import { PageHeader } from '@workspace/ui';

export const metadata = {
  title: 'Contact & Corporate Information | 180 Core — SIMPLICION PRIVATE LIMITED',
  description:
    'Official registered office address, corporate identity, phone, and email contact details for SIMPLICION PRIVATE LIMITED (180 Core).',
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-16 space-y-10">
      <PageHeader
        eyebrow="Corporate & Compliance"
        title="Contact & Registered Business Details"
        description="Official corporate entity, physical postal address, and merchant support contact information for 180 Core and 180 Pay."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="h-4 w-4 text-primary" />
            <span>Legal Entity</span>
          </div>
          <div className="text-base font-bold text-foreground">
            SIMPLICION PRIVATE LIMITED
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            CIN: U62099DL2026PTC469027
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            Udyam Registration: UDYAM-DL-09-0052751
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            <span>Registered Physical Postal Address</span>
          </div>
          <address className="not-italic text-sm text-muted-foreground leading-relaxed">
            DPT 808B, F-79 &amp; 80, DLF Prime Tower,
            <br />
            Okhla Industrial Area Phase-I,
            <br />
            New Delhi, South Delhi - 110020, Delhi, India
          </address>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Phone className="h-4 w-4 text-primary" />
            <span>Business Phone</span>
          </div>
          <a
            href="tel:+919381420546"
            className="text-base font-mono font-semibold text-foreground hover:text-primary transition-colors"
          >
            +91 9381420546
          </a>
          <p className="text-xs text-muted-foreground">
            Available Monday to Saturday, 10:00 AM to 7:00 PM IST.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Mail className="h-4 w-4 text-primary" />
            <span>Business Email</span>
          </div>
          <a
            href="mailto:simplicion.com@gmail.com"
            className="text-base font-mono font-semibold text-foreground hover:text-primary transition-colors"
          >
            simplicion.com@gmail.com
          </a>
          <p className="text-xs text-muted-foreground">
            For merchant onboarding, billing, and compliance inquiries.
          </p>
        </div>
      </div>
    </div>
  );
}
