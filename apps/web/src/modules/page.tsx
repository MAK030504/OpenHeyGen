import { Blocks } from 'lucide-react';
import { useRoute } from '../router.ts';
import { getStub } from '../stubs/index.ts';
import { StubBanner, StubButton } from '../stubs/ui.tsx';
import { AppPage } from './frame.tsx';
import { modules } from './registry.ts';

export default function ModulePage() {
  const slot = modules[useRoute().page]; if (!slot) return null;
  const { title, stub, Module } = slot;
  return <AppPage title={title}>{Module ? <Module /> : stub ? <>
    <section className="af-slot"><i aria-hidden="true"><Blocks size={24} /></i><h2>This is where the module goes</h2><p>{getStub(stub).will}</p><StubButton stub={stub} className="btn">What is missing</StubButton></section>
    <StubBanner stub={stub} />
  </> : null}</AppPage>;
}
