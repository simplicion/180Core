import React from 'react';
import { HeroSection } from '@/components/HeroSection';
import { ArchitectureAndCodeSection } from '@/components/ArchitectureAndCodeSection';
import { EcosystemStrip } from '@/components/EcosystemStrip';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ArchitectureAndCodeSection />
      <EcosystemStrip />
    </>
  );
}
