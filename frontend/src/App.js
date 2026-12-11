import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, Menu, User, X, MapPin } from "lucide-react";
import OdesseyPage from "./pages/OdesseyPage";
import RegisterPage from "./pages/RegisterPage";
import AuthPage, { storedAuth, clearAuth, USER_KEY } from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import "./App.css";

const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");

const schedule = [
  {
    day: "Day 1", title: "Lecture Series – Hybrid", date: "10th December 2026",
    items: [
      ["8:30 AM – 9:00 AM", "Verification", ""],
      ["9:00 AM – 9:15 AM", "Prayer and Lamp Lighting", ""],
      ["9:15 AM – 9:35 AM", "Welcome Address", ""],
      ["9:35 AM – 10:00 AM", "Inaugural Address", ""],
      ["10:00 AM – 12:00 PM", "Session 1 (Industry Talk)", ""],
      ["12:10 PM – 12:30 PM", "Brain Bytes", ""],
      ["12:30 PM – 1:30 PM", "Lunch Break", ""],
      ["1:30 PM – 2:30 PM", "Session 2 (Quantum Hardware)", ""],
      ["2:30 PM – 2:50 PM", "Brain Bytes Quiz – Round 2", ""],
      ["2:40 PM – 3:40 PM", "Guidance Session for Software Installation", ""],
    ],
  },
  {
    day: "Day 2", title: "Hands-On Workshop", date: "11th December 2026",
    items: [
      ["9:00 AM – 9:15 AM", "Speaker Introduction & Session Overview", ""],
      ["9:15 AM – 10:30 AM", "Hands-On Workshop – Part 1", ""],
      ["10:30 AM – 10:45 AM", "Tea Break", ""],
      ["10:45 AM – 12:00 PM", "Hands-On Workshop – Part 2", ""],
      ["12:00 PM – 1:00 PM", "Lunch Break", ""],
      ["1:00 PM – 2:15 PM", "Hands-On Workshop – Part 3", ""],
      ["2:15 PM – 2:30 PM", "Tea Break", ""],
      ["2:30 PM – 3:45 PM", "Hands-On Workshop – Part 4", ""],
      ["3:45 PM – 4:00 PM", "Day 2 Wrap-Up", ""],
    ],
  },
  {
    day: "Day 3", title: "Hackathon – Quantum Odyssey", date: "12th December 2026",
    items: [
      ["8:30 AM – 9:05 AM", "Registration", ""],
      ["9:05 AM – 9:30 AM", "Hackathon Briefing & Rules", ""],
      ["9:30 AM – 11:00 AM", "Quantum Odyssey – Session 1", ""],
      ["11:15 AM – 12:45 PM", "Quantum Odyssey – Session 2", ""],
      ["12:45 PM – 1:45 PM", "Lunch Break", ""],
      ["1:45 PM – 3:15 PM", "Quantum Odyssey – Final Sprint", ""],
      ["3:30 PM – 4:15 PM", "Evaluation", ""],
      ["4:15 PM – 4:45 PM", "Winner Announcement & Closing Ceremony", ""],
    ],
  },
];

const speakers = [
  {
    name: "Debarthi Pal",
    org: "IBM",
    role: "Research Engineer, IBM Quantum, Bengaluru",
    img: "/assets/Speakers/debarthi-pal.jpg",
    points: [
      "Research Engineer at IBM Quantum, Bengaluru, working on quantum error mitigation, error correction and quantum algorithms.",
      "M.Tech in Quantum Technology from IISc Bangalore, with a Master's in Physics from JNU and a Bachelor's in Physics from the University of Delhi.",
      "Her research covers circuit cutting, operator backpropagation and zero-noise extrapolation, in collaboration with IBM Research India and IISc.",
    ],
  },
  {
    name: "Prof. Madhu Thalakulam",
    org: "IISER Thiruvananthapuram",
    role: "Associate Professor, School of Physics",
    img: "/assets/Speakers/madhu-thalakulam.jpg",
    points: [
      "Associate Professor, School of Physics, and head of the Quantum Transport (QTran) Lab.",
      "Ph.D. from Rice University, with postdoc work at Wisconsin–Madison and Sandia National Labs.",
      "Works on quantum dot spin qubits, quantum electrical amplifiers, and low-temperature device measurements.",
    ],
  },
];
const faqs = [["Is there a fee?", "The event is free to attend. Registration is required as places are limited."], ["Do I need a laptop?", "A laptop is recommended for the hands-on labs and Quantum Sprint."], ["Will certificates be provided?", "Participants who complete the festival activities will receive certificates."]];


function App() {
  const [openFaq, setOpenFaq] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState(() => (storedAuth() || {}).user || null);
  useEffect(() => {
    document.title = "Qiskit Fall Fest 2026 · Amrita";
  }, []);
  // Re-validate a stored session against the backend (clears it if expired/invalid)
  useEffect(() => {
    const stored = storedAuth();
    if (!stored) return;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${stored.token}` } });
        if (res.status === 401) { clearAuth(); setUser(null); return; }
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            try { localStorage.setItem(USER_KEY, JSON.stringify(data.user)); } catch (_) { /* ignore */ }
          }
        }
      } catch (_) { /* offline: keep the cached user */ }
    })();
  }, []);
  const handleLogout = () => {
    clearAuth();
    setUser(null);
    setMenuOpen(false);
    window.location.href = window.location.pathname === "/odessey" ? "/odessey" : "/";
  };
  const go = () => setMenuOpen(false);
  const isOdessey = window.location.pathname === "/odessey";
  const isRegister = window.location.pathname === "/register";
  const isLogin = window.location.pathname === "/login";
  const isSignup = window.location.pathname === "/signup";
  const isDashboard = window.location.pathname === "/team-dashboard";
  return <div className="site-shell">
    <header className="nav-wrap" data-testid="site-navigation">
      <a className="brand" href="/" onClick={go} data-testid="brand-home-link"><img src="/assets/Pictogram/SVG/qiskit_white.svg" alt="Qiskit" data-testid="qiskit-logo" /><span>FALL<br /><b>FEST</b></span></a>
      <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation" data-testid="mobile-menu-button">{menuOpen ? <X /> : <Menu />}</button>
      <nav className={menuOpen ? "nav-links open" : "nav-links"} data-testid="main-navigation">
        {[['About', '/#about'], ['Schedule', '/#schedule'], ['Speakers', '/#speakers'], ['FAQs', '/#faqs'], ['Odessey', '/odessey']].map(([label, href]) => <a key={label} href={href} onClick={go} data-testid={`nav-${label.toLowerCase()}-link`}>{label}</a>)}
        {user ? (
          <>
            <a href="/team-dashboard" onClick={go} data-testid="nav-dashboard-link">Dashboard</a>
            <span className="nav-user" data-testid="nav-username" title={user.email}><User size={15} /> {user.name}</span>
            <button type="button" className="nav-register nav-logout" onClick={handleLogout} data-testid="nav-logout-button">Log out</button>
          </>
        ) : (
          <a href="/login" onClick={go} data-testid="nav-login-link">Login/Signup</a>
        )}
      </nav>
    </header>

    {isOdessey ? <OdesseyPage user={user} /> : isRegister ? <RegisterPage user={user} /> : isLogin ? <AuthPage mode="login" onAuth={setUser} /> : isSignup ? <AuthPage mode="signup" onAuth={setUser} /> : isDashboard ? <DashboardPage user={user} /> : (
    <main id="top">
      <section className="hero" data-testid="hero-section">
        <div className="hero-copy">
          <p className="eyebrow" data-testid="hero-eyebrow">Qiskit Fall Fest 2026<span>  ///</span><span></span> Amrita Vishwa Vidyapeetham, Amritapuri</p>
          <h1 data-testid="hero-title">Quantum<br /><em>starts here.</em></h1>
          <p className="hero-subtitle" data-testid="hero-subtitle">Celebrating a decade of quantum on the cloud.</p>
          <div className="hero-actions"><a className="button button-primary" href="/odessey" data-testid="hero-odessey-button">{user ? "Go to Odessey" : "Explore Odessey"} <ArrowUpRight size={17} /></a><a className="button button-ghost" href="#event" data-testid="hero-event-button">View event <ArrowUpRight size={17} /></a></div>
        </div>
        <div className="hero-meta" data-testid="hero-event-meta"><div><CalendarDays size={18} /><span>10th – 12th<br /><b>December 2026</b></span></div><div><MapPin size={18} /><span>Amritapuri<br /><b>Campus, Kerala</b></span></div></div>
        <div className="hero-stamp" data-testid="hero-campus-note">IN-PERSON ONLY<br /><span>AMRITAPURI CAMPUS</span></div>
      </section>

      <section className="intro section" id="event" data-testid="about-section"><div className="section-kicker">01 <span>ABOUT THE FEST</span></div><div className="intro-layout"><h2 data-testid="about-heading">Student-led<br /><span>quantum festival</span><br />powered by Qiskit.</h2><div className="intro-text"><p>Organized by students at Amrita Vishwa Vidyapeetham, Amritapuri Campus. Join workshops and speaker sessions to explore quantum computing with Qiskit through interactive learning activities.</p><div className="tracks"><div data-testid="track-learn"><b>01</b><strong>Technical Talks</strong><span>Hybrid lecture series featuring IBM and hardware domain experts covering quantum architecture, frontier research, and career pathways.</span></div><div data-testid="track-build"><b>02</b><strong>Workshop</strong><span>Hands-on Qiskit workshop with IBM-certified speakers. Build quantum circuits, run on simulators and real hardware.</span></div><div data-testid="track-compete"><b>03</b><strong>Quantum Odyssey</strong><span>Team-based hackathon-style competition with problem sets ranging from beginner to advanced, with prizes for top performers.</span></div></div><div className="partner-row" data-testid="partner-row"><small>In partnership with</small><div className="partner-marks"><img src="/assets/IBM_Quantum/Raster/RGB/IBM_Quantum_logotype_pos_RGB.png" alt="IBM Quantum" data-testid="ibm-quantum-logo" /><img src="/assets/Pictogram/SVG/qiskit_purple-60.svg" alt="Qiskit" data-testid="partner-qiskit-mark" /></div></div></div></div></section>

      <section className="schedule section" id="schedule" data-testid="schedule-section"><div className="section-kicker">02 <span>THE PROGRAM</span></div><div className="section-heading-row"><h2 data-testid="schedule-heading">Event<br /><span>schedule.</span></h2><p>Three days of lectures, hands-on workshops, and a hackathon. This is an in-person event held at Amrita Vishwa Vidyapeetham, Amritapuri Campus. Attendance requires physical presence at the venue.</p></div><div className="day-grid">{schedule.map((day) => <article className="day-card" key={day.day} data-testid={`schedule-${day.day.toLowerCase().replace(' ', '-')}`}><div className="day-top"><div><span>{day.day}</span><h3>{day.title}</h3></div><time>{day.date}</time></div><div className="schedule-list">{day.items.map(([time, title, speaker], i) => <div className="schedule-row" key={i} data-testid={`schedule-item-${day.day}-${i}`}><time>{time}</time><div><strong>{title}</strong>{speaker && <small>{speaker}</small>}</div></div>)}</div></article>)}</div></section>

      <section className="people section" id="speakers" data-testid="speakers-section"><div className="section-kicker">03 <span>PEOPLE</span></div><div className="section-heading-row"><h2 data-testid="speakers-heading">Speakers<br /><span>& mentors.</span></h2><p>Industry professionals and researchers leading the technical talks, hands-on workshop, and hackathon reviews.</p></div><div className="speaker-grid">{speakers.map((s, i) => <article className="person speaker-card" key={s.name} data-testid={`speaker-card-${i}`}><figure className="speaker-photo"><img src={s.img} alt={s.name} loading="lazy" /><span className="speaker-index">{String(i + 1).padStart(2, '0')}</span><img className="speaker-qiskit-mark" src="/assets/Pictogram/SVG/qiskit_white.svg" alt="" /></figure><div className="speaker-body"><p className="speaker-org">{s.org}</p><h3>{s.name}</h3><p className="speaker-role">{s.role}</p><ul className="speaker-points">{s.points.map((point, j) => <li key={j}>{point}</li>)}</ul></div></article>)}</div></section>

      <section className="faq section" id="faqs" data-testid="faq-section"><div className="section-kicker">04 <span>GOOD TO KNOW</span></div><div className="section-heading-row"><h2 data-testid="faq-heading">Frequently<br /><span>asked questions.</span></h2></div><div className="faq-list">{faqs.map(([q, a], i) => <div className={`faq-item ${openFaq === i ? 'active' : ''}`} key={q} data-testid={`faq-item-${i}`}><button onClick={() => setOpenFaq(openFaq === i ? null : i)} data-testid={`faq-question-${i}`} aria-expanded={openFaq === i}><span>{q}</span><ChevronDown size={20} /></button>{openFaq === i && <p data-testid={`faq-answer-${i}`}>{a}</p>}</div>)}</div></section>

      <section className="venue" data-testid="venue-section"><div className="venue-content"><div className="section-kicker">05 <span>FIND US</span></div><h2 data-testid="venue-heading">See you<br /><em>at Amritapuri.</em></h2><p data-testid="venue-address">Amrita Vishwa Vidyapeetham, Amritapuri Campus<br />Clappana P.O., Vallikavu, Kerala 690525, India</p><a className="button button-primary" href="https://maps.google.com/?q=Amrita+Vishwa+Vidyapeetham+Amritapuri" target="_blank" rel="noreferrer" data-testid="venue-map-button">Open in maps <ArrowUpRight size={17} /></a></div><div className="venue-mark">A<sup>+</sup></div></section>
    </main>
    )}
    <footer data-testid="site-footer"><div className="footer-brand"><img src="/assets/Pictogram/SVG/qiskit_white.svg" alt="Qiskit" /><span>FALLFEST<br /><b>AMRITA</b></span></div><div><p>Celebrating a decade of quantum on the cloud</p></div><div className="powered-by" data-testid="powered-by"><small>Powered by</small><img src="/assets/IBM_Quantum/Raster/RGB/IBM_Quantum_logotype_rev_RGB.png" alt="IBM Quantum" data-testid="ibm-quantum-footer-logo" /></div><small>© 2026 Qiskit Fall Fest · Amrita Vishwa Vidyapeetham</small></footer>
  </div>;
}

export default App;