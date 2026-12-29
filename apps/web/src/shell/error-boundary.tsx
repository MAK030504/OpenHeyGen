import { useT } from './language.ts';
import { Button, EmptyState } from '@openheygen/ui-theme';
import { TriangleAlert } from 'lucide-react';
import { Component, type ReactNode } from 'react';

/** Keeps one broken page from taking down the rest. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error : new Error(String(error)) }; }
  private retry = () => {
    // A page file that failed to download stays failed until the browser reloads, usually after an update.
    if (/dynamically imported module|importing a module script|module script failed|preload css/i.test(this.state.error?.message ?? '')) location.reload();
    else this.setState({ error: null });
  };
  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <Failure error={error} retry={this.retry}/>;
  }
}

function Failure({ error, retry }: {error:Error; retry:()=>void}) {
  const t = useT();
  return <div role="alert"><EmptyState icon={<TriangleAlert />} title={t('This page stopped working')} action={<div className="sh-row"><Button variant="primary" onClick={retry}>{t('Try again')}</Button><a className="btn" href="#/home">{t('Go to home')}</a></div>}>
      {t('Your saved projects are not affected.')}
      <details><summary>{t('Details')}</summary>{error.message}</details>
    </EmptyState></div>;
}
