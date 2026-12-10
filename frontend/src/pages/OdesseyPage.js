import { useEffect } from "react";
import { ArrowLeft, ArrowUpRight, CalendarDays } from "lucide-react";

function OdesseyPage() {
  useEffect(() => {
    document.title = "Odessey · Qiskit Fall Fest 2026";
    window.scrollTo(0, 0);
  }, []);
  return (
    <main id="top" className="odessey-page" data-testid="odessey-page">
      <div className="odessey-content">
        <a className="odessey-back" href="/" data-testid="odessey-back-link">
          <ArrowLeft size={16} /> Back to festival
        </a>
        <div className="section-kicker odessey-kicker">06 <span>ODESSEY</span></div>
        <h1 data-testid="odessey-heading">
          Our qubits are still in superposition.
        </h1>
        <p className="odessey-open" data-testid="odessey-open-date">
          Quantum Odessey will open on <b>December 12, 2026</b>.
        </p>
        <p className="odessey-collab" data-testid="odessey-message">
          Come back then and we&apos;ll collapse into something great.
        </p>
        <div className="odessey-meta" data-testid="odessey-meta">
          <CalendarDays size={18} />
          <span>Opens <b>12th December 2026</b> · Team-based CTF · Amritapuri Campus</span>
        </div>
        <div className="hero-actions">
          <a className="button button-primary" href="/register" data-testid="odessey-register-button">
            Register for Odessey <ArrowUpRight size={17} />
          </a>
          <a className="button button-ghost" href="/" data-testid="odessey-home-button">
            View festival <ArrowUpRight size={17} />
          </a>
        </div>
      </div>
      <div className="odessey-mark" aria-hidden="true">|0&gt;</div>
    </main>
  );
}

export default OdesseyPage;
