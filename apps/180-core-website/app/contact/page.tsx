import React from 'react';
import type { Metadata } from 'next';
import { Building2, Mail, MapPin, Phone } from 'lucide-react';
import { SITE_URL } from '@/lib/urls';

export const metadata: Metadata = {
  title: 'Contact & Corporate Information | SIMPLICION PRIVATE LIMITED',
  description:
    'Official registered office address, corporate identity, phone, and email contact details for SIMPLICION PRIVATE LIMITED (180 Core).',
  alternates: {
    canonical: `${SITE_URL}/contact`,
  },
};

export default function ContactPage() {
  return (
    <div className="bg-background">
      <section className="relative border-b border-zinc-300 dark:border-zinc-800 bg-grid-architectural">
        <div className="mx-auto max-w-7xl border-x border-zinc-300 dark:border-zinc-800 bg-background/95 backdrop-blur-sm">
          <div className="p-8 sm:p-12 lg:p-16 border-b border-zinc-300 dark:border-zinc-800">
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-primary mb-3">
              // CORPORATE &amp; COMPLIANCE
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-foreground">
              Contact &amp; Registered Business Details
            </h1>
            <p className="mt-4 max-w-2xl text-base text-muted-foreground leading-relaxed">
              Official corporate entity, physical postal address, and merchant support contact information for 180 Core and 180 Pay.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-300 dark:divide-zinc-800 border-b border-zinc-300 dark:border-zinc-800">
            <div className="p-8 sm:p-10 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  <Building2 className="h-4 w-4 text-primary" />
                  <span>Legal Entity</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">CORP-01</span>
              </div>
              <div className="text-lg font-bold text-foreground">
                SIMPLICION PRIVATE LIMITED
              </div>
              <div className="space-y-1 text-xs font-mono text-muted-foreground">
                <div>CIN: U62099DL2026PTC469027</div>
                <div>Udyam Registration: UDYAM-DL-09-0052751</div>
              </div>
            </div>

            <div className="p-8 sm:p-10 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  <MapPin className="h-4 w-4 text-primary" />
                  <span>Registered Physical Postal Address</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">CORP-02</span>
              </div>
              <address className="not-italic text-sm text-muted-foreground leading-relaxed font-mono">
                DPT 808B, F-79 &amp; 80, DLF Prime Tower,
                <br />
                Okhla Industrial Area Phase-I,
                <br />
                New Delhi, South Delhi - 110020, Delhi, India
              </address>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-300 dark:divide-zinc-800">
            <div className="p-8 sm:p-10 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  <Phone className="h-4 w-4 text-primary" />
                  <span>Business Phone</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">CORP-03</span>
              </div>
              <a
                href="tel:+919381420546"
                className="block text-lg font-mono font-bold text-foreground hover:text-primary transition-colors"
              >
                +91 9381420546
              </a>
              <p className="text-xs text-muted-foreground">
                Available Monday to Saturday, 10:00 AM to 7:00 PM IST.
              </p>
            </div>

            <div className="p-8 sm:p-10 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  <Mail className="h-4 w-4 text-primary" />
                  <span>Business Email</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">CORP-04</span>
              </div>
              <a
                href="mailto:simplicion.com@gmail.com"
                className="block text-lg font-mono font-bold text-foreground hover:text-primary transition-colors"
              >
                simplicion.com@gmail.com
              </a>
              <p className="text-xs text-muted-foreground">
                For merchant onboarding, billing, and compliance inquiries.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
