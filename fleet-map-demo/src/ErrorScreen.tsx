import { Component, type ReactNode } from "react";

function text(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

/** Last resort for errors outside React: a plain message on the page. */
export function showFatal(err: unknown): void {
  if (document.getElementById("demo-fatal")) return;
  const box = document.createElement("div");
  box.id = "demo-fatal";
  box.className = "demo-fatal";
  box.innerHTML = "<h1>The demo couldn't start</h1><p>Reload the page. If this stays, send this message:</p><pre></pre>";
  box.querySelector("pre")!.textContent = `${text(err)}\n${navigator.userAgent}`;
  document.body.appendChild(box);
}

/** Catches errors while drawing the app and shows them instead of a black screen. */
export class ErrorScreen extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  render() {
    if (this.state.error == null) return this.props.children;
    return (
      <div className="demo-fatal">
        <h1>The demo couldn't start</h1>
        <p>Reload the page. If this stays, send this message:</p>
        <pre>{`${text(this.state.error)}\n${navigator.userAgent}`}</pre>
      </div>
    );
  }
}
