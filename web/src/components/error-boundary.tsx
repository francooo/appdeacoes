"use client";

import { Component, type ReactNode } from "react";
import { reportClientError } from "@/lib/report-error";

/**
 * Segura erros de exibição de um pedaço da tela, para que ele não derrube a página.
 * `fallback` recebe `reset`, que tenta exibir de novo.
 */
export class ErrorBoundary extends Component<
  { where: string; fallback: (reset: () => void) => ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportClientError(error, this.props.where);
  }

  reset = () => this.setState({ failed: false });

  render() {
    return this.state.failed ? this.props.fallback(this.reset) : this.props.children;
  }
}
