import { useRoute } from '../router.ts';
import { AppPage } from './frame.tsx';
import { modules } from './registry.ts';

/** A finished module gets the frame around it. Until then the screen shows the whole design. */
export default function ModulePage() {
  const slot = modules[useRoute().page]; if (!slot) return null;
  const { title, Module, Screen } = slot;
  return Module ? <AppPage title={title}><Module /></AppPage> : <Screen />;
}
