import ChatWidget from './components/ChatWidget';

const asset = (path: string) => `/Best-Portfolio-for-restaurant/assets/img/${path}`;

const experiences = [
  { number: '01', title: 'The restaurant', text: 'Settle in for beautifully prepared food, thoughtful service and an easy-going atmosphere. From a relaxed lunch to an evening meal, make time for something delicious.', image: 'services/services-1.webp', alt: 'Le Rustique hospitality and dining space' },
  { number: '02', title: 'The bar', text: 'Meet for a refreshing drink, good conversation and a little music. It is a welcoming place to catch up, unwind and let the day slow down.', image: 'features/features-4.webp', alt: 'Le Rustique bar and social atmosphere' },
  { number: '03', title: 'A comfortable stay', text: 'Make Le Rustique part of your Nanyuki getaway. Ask our team about the rooms, availability and the details that will make your stay comfortable.', image: 'about/about-portrait-7.webp', alt: 'Le Rustique accommodation experience' },
];

const amenities = [
  { icon: '✳', title: 'Swimming pool', text: 'Make a little time for a refreshing swim and a slower afternoon.' },
  { icon: '⌂', title: 'Rooms', text: 'Stay a little longer with comfortable accommodation in Nanyuki.' },
  { icon: '◒', title: 'Bar & restaurant', text: 'Good food, drinks and warm hospitality in one welcoming destination.' },
  { icon: '♡', title: 'Children’s playground', text: 'A family-friendly space where younger guests can enjoy their visit too.' },
  { icon: '❋', title: 'Spa', text: 'Make room for a restorative pause and a moment of self-care.' },
  { icon: '◇', title: 'Gift shop', text: 'Browse thoughtful finds and take a little memory of your visit with you.' },
  { icon: '✧', title: 'Security', text: 'A visible security presence helps guests feel at ease while they enjoy their time here.' },
  { icon: '⌁', title: 'Outdoor setting', text: 'Enjoy relaxed outdoor moments, fresh air and a change of pace.' },
];

export default function App() {
  return (
    <main className="site-shell" id="home">
      <div className="announcement"><span>LE RUSTIQUE · NANYUKI, KENYA</span><span>Make a day of it. Stay a little longer.</span></div>
      <header className="site-header">
        <a className="brand" href="#home" aria-label="Le Rustique home">
          <span className="brand-mark">LR</span>
          <span><strong>LE RUSTIQUE</strong><small>BAR · RESTAURANT · ACCOMMODATION</small></span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#experience">Discover</a><a href="#amenities">Experiences</a><a href="#stay">Stay</a><a href="#guest-chat">Enquire</a><a href="/Best-Portfolio-for-restaurant/order/">Order online</a>
        </nav>
        <a className="header-cta" href="/Best-Portfolio-for-restaurant/order/">Order online <span>↗</span></a>
      </header>

      <section className="hero" id="welcome">
        <img className="hero-photo" src={asset('about/about-18.webp')} alt="A glimpse of Le Rustique in Nanyuki" fetchPriority="high" />
        <div className="hero-shade" />
        <div className="hero-content">
          <span className="eyebrow light">A PLACE TO GATHER · NANYUKI</span>
          <h1>Come for the moment.<br /><em>Stay for the feeling.</em></h1>
          <p>Good food, relaxed outdoor moments and warm hospitality. Discover a little more of what makes Le Rustique a place to enjoy in Nanyuki.</p>
          <div className="hero-actions"><a className="primary-link" href="#experience">Explore Le Rustique <span>↓</span></a><a className="hero-call" href="/Best-Portfolio-for-restaurant/order/">Order burgers & wood-fired pizza ↗</a><a className="hero-call" href="tel:+254721609601">Call +254 7216 09601</a></div>
        </div>
        <div className="hero-caption"><span>01 / THE LE RUSTIQUE EXPERIENCE</span><span>1247 Along Mt. Kenya Road</span></div>
      </section>

      <section className="welcome-strip">
        <span className="eyebrow">MORE THAN A PLACE TO EAT</span>
        <p>A destination for <em>good company,</em> family time, a restful stay and the simple pleasure of slowing down.</p>
        <a href="#amenities">See what awaits <span>↗</span></a>
      </section>

      <section className="experience-section section-pad" id="experience">
        <div className="section-heading">
          <div><span className="eyebrow">A DAY WELL SPENT</span><h2>Find your kind<br /><em>of moment.</em></h2></div>
          <p>Whether you are meeting friends, sharing a meal, planning a family outing or looking for somewhere to stay, there is more to discover at Le Rustique.</p>
        </div>
        <div className="experience-grid">
          {experiences.map((item) => <article className="experience-card" key={item.number}>
            <div className="experience-image"><img src={asset(item.image)} alt={item.alt} loading="lazy" /><span>{item.number}</span></div>
            <div className="experience-copy"><h3>{item.title}</h3><p>{item.text}</p><a href="#guest-chat">Ask us about it <span>↗</span></a></div>
          </article>)}
        </div>
      </section>

      <section className="amenities-section" id="amenities">
        <div className="amenities-photo"><img src={asset('features/features-2.webp')} alt="A view from the Le Rustique experience" loading="lazy" /><div className="photo-note"><span>YOUR TIME, YOUR WAY</span><strong>Make a day<br />of it.</strong></div></div>
        <div className="amenities-content">
          <span className="eyebrow">ROOM TO ENJOY MORE</span><h2>One destination.<br /><em>Many ways to unwind.</em></h2>
          <p>Bring your favourite people and choose your own pace. Explore the experiences and facilities available at Le Rustique.</p>
          <div className="amenity-grid">
            {amenities.map((item) => <article className="amenity" key={item.title}><span className="amenity-icon">{item.icon}</span><div><h3>{item.title}</h3><p>{item.text}</p></div></article>)}
          </div>
          <a className="text-link" href="#guest-chat">Ask about facilities & availability <span>↗</span></a>
        </div>
      </section>

      <section className="family-section section-pad">
        <div className="family-copy"><span className="eyebrow">GOOD TIMES FOR EVERY GENERATION</span><h2>Bring everyone.<br /><em>Make memories.</em></h2><p>From a meal together to a family outing, Le Rustique offers spaces and experiences to enjoy across the day. Little guests can look forward to the children’s playground while grown-ups take time to relax.</p><a className="text-link" href="#guest-chat">Plan a family visit <span>↗</span></a></div>
        <div className="family-image"><img src={asset('features/features-6.webp')} alt="A welcoming space at Le Rustique" loading="lazy" /><span>THE JOY IS IN THE TIME TOGETHER</span></div>
      </section>

      <section className="stay-section" id="stay">
        <img src={asset('about/about-portrait-7.webp')} alt="Le Rustique accommodation setting" loading="lazy" />
        <div className="stay-overlay" />
        <div className="stay-content"><span className="eyebrow light">MAKE NANYUKI YOURS FOR A WHILE</span><h2>Not just a visit.<br /><em>A place to stay.</em></h2><p>Turn a lovely day into a longer escape. Ask about our rooms, accommodation options and availability directly with the Le Rustique team.</p><a className="primary-link" href="#guest-chat">Enquire about a stay <span>↗</span></a></div>
      </section>

      <section className="details-section section-pad">
        <div className="details-intro"><span className="eyebrow">THE LITTLE DETAILS MATTER</span><h2>Feel welcome.<br /><em>Feel at ease.</em></h2><p>Thoughtful hospitality is about more than the menu. Enjoy a relaxed setting, outdoor internet access, classic groove music and a security presence during your visit.</p></div>
        <div className="detail-list">
          <div><span>01</span><strong>Relaxed outdoor setting</strong><p>Space to enjoy fresh air and unhurried moments.</p></div>
          <div><span>02</span><strong>Fast outdoor internet</strong><p>Stay connected while you enjoy the atmosphere.</p></div>
          <div><span>03</span><strong>Classic groove music</strong><p>A familiar soundtrack for good company.</p></div>
          <div><span>04</span><strong>Guest security</strong><p>A security presence to support a comfortable visit.</p></div>
        </div>
      </section>

      <section className="gallery-section">
        <div className="gallery-heading"><span className="eyebrow">A FEW REASONS TO COME BY</span><h2>Take a look <em>around.</em></h2></div>
        <div className="gallery-grid">
          <img src={asset('services/services-1.webp')} alt="Le Rustique hospitality" loading="lazy" />
          <img src={asset('features/features-1.webp')} alt="A detail from Le Rustique" loading="lazy" />
          <img src={asset('features/features-4.webp')} alt="Le Rustique spaces" loading="lazy" />
          <img src={asset('misc/misc-5.webp')} alt="A moment at Le Rustique" loading="lazy" />
        </div>
      </section>

      <section className="visit-cta">
        <span className="eyebrow light">YOUR TABLE, YOUR STAY, YOUR NEXT GOOD DAY</span>
        <h2>We would love<br /><em>to welcome you.</em></h2>
        <p>Talk to our team about dining, rooms, facilities, group visits or anything you would like to know before you arrive.</p>
        <div className="visit-actions"><a className="primary-link" href="/Best-Portfolio-for-restaurant/order/">Order food online <span>↗</span></a><a className="primary-link" href="#guest-chat">Chat with Le Rustique <span>↗</span></a><a href="tel:+254721609601">+254 7216 09601</a></div>
      </section>

      <section className="intro" id="guest-chat">
        <div className="chat-intro"><span className="eyebrow">LET'S MAKE A PLAN</span><h2>Ask us anything.</h2><p>Chat with the Le Rustique guest assistant about dining, accommodation, facilities and visiting us. Our team can confirm details that need a human response.</p><div className="contact-lines"><a href="tel:+254721609601">+254 7216 09601</a><a href="tel:+254796071670">+254 7960 71670</a><a href="mailto:contactlerustique@gmail.com">contactlerustique@gmail.com</a></div></div>
        <ChatWidget />
      </section>

      <footer className="site-footer"><strong>LE RUSTIQUE</strong><span>1247 Along Mt. Kenya Road, Nanyuki, Laikipia County, Kenya</span><span>Mon–Sat · 8:00 AM–9:00 PM</span><a href="https://maps.google.com/?q=Le+Rustique+Nanyuki" target="_blank" rel="noreferrer">Find us ↗</a></footer>
    </main>
  );
}
