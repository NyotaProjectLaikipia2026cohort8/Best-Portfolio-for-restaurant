import ChatWidget from './components/ChatWidget';

export default function App() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <a className="brand" href="#home" aria-label="Le Rustique home">
          <span className="brand-mark">LR</span>
          <span><strong>LE RUSTIQUE</strong><small>BAR · RESTAURANT · ACCOMMODATION</small></span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#welcome">Welcome</a><a href="#guest-chat">Guest chat</a>
          <a href="tel:+254721609601">Call us</a>
        </nav>
      </header>
      <section className="hero" id="welcome">
        <div className="hero-copy">
          <span className="eyebrow">A LITTLE RUSTIC. A LOT TO LOVE.</span>
          <h1>Good food.<br /><em>Unhurried moments.</em></h1>
          <p>Discover relaxed outdoor dining, thoughtful hospitality and comfortable accommodation in the heart of Nanyuki.</p>
          <div className="hero-actions">
            <a className="primary-link" href="#guest-chat">Chat with our team <span>↗</span></a>
            <a className="quiet-link" href="tel:+254721609601">+254 7216 09601</a>
          </div>
        </div>
        <div className="hero-note"><span>NAIROBI · LAIKIPIA · KENYA</span><strong>Make room<br />for a good time.</strong></div>
      </section>
      <section className="intro" id="guest-chat">
        <div><span className="eyebrow">WE'RE HERE TO HELP</span><h2>Ask us anything.</h2><p>Talk to the Le Rustique guest assistant about dining, accommodation and visiting us. Our team can confirm details that need a human response.</p></div>
        <ChatWidget />
      </section>
      <footer className="site-footer"><strong>LE RUSTIQUE</strong><span>1247 Along Mt. Kenya Road, Nanyuki, Laikipia County, Kenya</span><span>Mon–Sat · 8:00 AM–9:00 PM</span></footer>
    </main>
  );
}