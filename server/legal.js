// Terms, privacy, refunds, contact and community guidelines. Razorpay asks for these pages on the
// live site before it switches on payments, and Indian law (IT Rules 2021, DPDP Act 2023) expects
// a grievance officer and a privacy notice.
//
// THESE ARE TEMPLATES, NOT LEGAL ADVICE. Have a lawyer check them before launch. The business
// details come from the server's .env: LEGAL_NAME, SUPPORT_EMAIL, SUPPORT_PHONE, BUSINESS_ADDRESS,
// GRIEVANCE_OFFICER. A missing value shows as [in brackets] so it is easy to spot.
import { SKUS, FREE_FLOORS, INACTIVE_RELEASE_DAYS, MARKETPLACE_FEE_PCT } from '../shared/config.js';

const UPDATED = '15 December 2026';

export function legalInfo(env) {
  const v = (k, label) => (env[k] || '').trim() || `[${label}]`;
  return {
    name: v('LEGAL_NAME', 'registered business name'),
    email: v('SUPPORT_EMAIL', 'support email'),
    phone: v('SUPPORT_PHONE', 'support phone'),
    address: v('BUSINESS_ADDRESS', 'registered address'),
    officer: v('GRIEVANCE_OFFICER', 'grievance officer name'),
    missing: ['LEGAL_NAME', 'SUPPORT_EMAIL', 'BUSINESS_ADDRESS'].filter((k) => !(env[k] || '').trim()),
  };
}

const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

export function legalPages(I, esc) {
  const e = (s) => esc(s);
  const mail = `<a href="mailto:${e(I.email)}">${e(I.email)}</a>`;
  const paid = Object.values(SKUS);
  const priceList = `<ul>${paid.map((s) => `<li>${e(s.label)}: ${inr(s.price)}${s.days ? ` for ${s.days} days` : ', one-time'}</li>`).join('')}</ul>`;
  return {
    '/terms': {
      title: 'Terms of use',
      desc: 'The rules for using Business City, claiming plots and buying upgrades.',
      body: `<h1>Terms of use</h1><p class="muted">Last updated ${UPDATED}. Business City is run by ${e(I.name)} ("we").</p>
<h2>1. The service</h2><p>Business City is a 3D city on the web. Founders claim a plot, build an HQ and show their products. Visitors walk, ride, drive and fly around the city. You must be 18 or older, or have a parent's or guardian's permission, to create an account.</p>
<h2>2. Your account</h2><p>Keep your password safe; you are responsible for what happens in your account. One free standard plot per person. We may close accounts that use several identities to take more free plots.</p>
<h2>3. Plots and HQs</h2><p>A plot is a place in our city, not land or property. Each founder gets one free standard plot and ${FREE_FLOORS} free floors. An HQ that sees no activity from its owner for ${INACTIVE_RELEASE_DAYS} days may be released so someone else can build there; we warn the owner in the city first. When new districts open, people on the waitlist get first pick for a short time.</p>
<h2>4. What you put in your HQ</h2><p>You keep the rights to your name, logo, text, images and links. You give us permission to show them in the city, on its public pages and in previews when people share links. You promise you have the right to use them, and that they are lawful and honest. See the <a href="/guidelines">community guidelines</a>. We may hide or remove content that breaks these terms.</p>
<h2>5. Paid upgrades</h2><p>Extra floors, extra plots, screen ads, billboards, featured spots, coin drops, Analytics Pro and garage looks are paid upgrades. Prices are shown before you pay and include GST where it applies. Time-limited upgrades end when their period is over and do not renew on their own. Garage looks are one-time purchases that stay on your account; they change how a vehicle looks, never how fast it goes. See the <a href="/refunds">refund policy</a>.</p>
<h2>6. Coins</h2><p>Coins are earned by playing (daily visits, quests, coin crates, courier runs). They cannot be bought, sold, transferred or exchanged for money, and they have no value outside the city.</p>
<h2>7. Selling an HQ</h2><p>Founders may sell an HQ to another founder in the Auction House. We charge a ${MARKETPLACE_FEE_PCT}% fee on the sale price. Buyer and seller are responsible for anything they agree outside the city.</p>
<h2>8. Ads</h2><p>Every paid ad on a city screen or billboard is labelled as an ad. Advertisers are responsible for their ads.</p>
<h2>9. Things you must not do</h2><ul><li>Break the law, mislead people or pretend to be someone else.</li><li>Use a company's name or logo without its permission.</li><li>Attack, overload, scrape or try to break into the service.</li><li>Use bots to collect coins, set race times or take plots.</li></ul>
<h2>10. Availability and changes</h2><p>We work to keep the city running but cannot promise it will never be down. We may change the city, its features and these terms; we will tell you about important changes in the city before they apply.</p>
<h2>11. Liability</h2><p>As far as the law allows, our total liability to you is limited to what you paid us in the 12 months before the claim.</p>
<h2>12. Law and disputes</h2><p>These terms are governed by the laws of India. Talk to us first at ${mail}; if we cannot resolve it, the courts of [city] have jurisdiction.</p>
<h2>13. Contact</h2><p>${e(I.name)}, ${e(I.address)}. Email ${mail}.</p>`,
    },
    '/privacy': {
      title: 'Privacy policy',
      desc: 'What Business City collects, why, and your rights under the DPDP Act 2023.',
      body: `<h1>Privacy policy</h1><p class="muted">Last updated ${UPDATED}. ${e(I.name)} is the data fiduciary for Business City.</p>
<h2>What we collect</h2><ul><li><b>Account:</b> display name, email address and a hashed password.</li><li><b>Your HQ:</b> what you add to it (name, logo, text, products, links, team, jobs).</li><li><b>Activity in the city:</b> HQ visits, product clicks, quests, coins, race times. Founders see visitor counts for their own HQ, not who the visitors are.</li><li><b>Payments:</b> handled by Razorpay. We receive the order and payment IDs and the amount, never your card or UPI details.</li><li><b>Technical:</b> IP address and browser type, kept for security and abuse prevention.</li><li><b>Live position:</b> while you are in the city, your position and avatar are shared with people near you so you can see each other. It is not stored.</li></ul>
<h2>Why we use it</h2><p>To run your account and HQ, show the city, process payments, keep the city safe, and count visits for founders' analytics. We do not sell personal data and do not use third-party advertising trackers.</p>
<h2>Cookies and storage</h2><p>One sign-in cookie, and browser storage for settings such as sound, quality and your best race times.</p>
<h2>How long we keep it</h2><p>While your account is open. To delete your account, email ${mail} from the address you signed up with; we remove your personal data within 30 days, except what the law requires us to keep (for example payment records for tax).</p>
<h2>Your rights</h2><p>Under the Digital Personal Data Protection Act 2023 you can ask for a summary of your data, correction, erasure, and to nominate someone to act for you. Write to ${mail}. You may also complain to the Data Protection Board of India.</p>
<h2>Grievance officer</h2><p>${e(I.officer)}, ${e(I.name)}, ${e(I.address)}. Email ${mail}. We acknowledge complaints within 24 hours and resolve them within 15 days.</p>
<h2>Children</h2><p>The city is not meant for children under 18 without a parent's or guardian's consent.</p>`,
    },
    '/refunds': {
      title: 'Refund and cancellation policy',
      desc: 'How refunds work for paid upgrades in Business City.',
      body: `<h1>Refund and cancellation policy</h1><p class="muted">Last updated ${UPDATED}.</p>
<p>Everything we sell is digital and starts as soon as the payment goes through. Nothing renews on its own, so there is nothing to cancel.</p>
<h2>Full refund</h2><ul><li>You were charged but the upgrade did not appear on your account.</li><li>You were charged twice for the same thing.</li><li>The upgrade did not work as described and we could not fix it within 3 days.</li><li>You ask within 48 hours of buying and the upgrade has not been used yet (for example the extra floors are not built, the ad has not been shown).</li></ul>
<h2>Partial refund</h2><p>For time-limited upgrades (floors, plots, ads, billboards, featured spots, coin drops, Analytics Pro) we refund the unused days if we remove your content for a reason that is not your fault, or if the city is down for more than 24 hours in a row.</p>
<h2>No refund</h2><ul><li>When an HQ or ad is removed because it broke the <a href="/terms">terms</a> or the <a href="/guidelines">community guidelines</a>.</li><li>For days already used, once the 48-hour window has passed.</li></ul>
<h2>How to ask</h2><p>Email ${mail} with your account email and the payment ID from your receipt. We reply within 2 working days. Approved refunds go back to the original payment method through Razorpay within 5 to 7 working days.</p>
<h2>Prices</h2>${priceList}`,
    },
    '/contact': {
      title: 'Contact us',
      desc: 'How to reach the team behind Business City.',
      body: `<h1>Contact us</h1>
<div class="card"><b>${e(I.name)}</b><p>${e(I.address)}</p><p>Email: ${mail}<br>Phone: ${e(I.phone)}</p><p class="muted">We reply within 2 working days.</p></div>
<h2>Grievance officer</h2><p>${e(I.officer)} · ${mail}</p>
<h2>Report something in the city</h2><p>Use the Report button on the HQ's card in the city, or email us with the link.</p>`,
    },
    '/guidelines': {
      title: 'Community guidelines',
      desc: 'What is and is not allowed in Business City.',
      body: `<h1>Community guidelines</h1><p>Business City is a place to show real work. Keep it honest and welcoming.</p>
<h2>Allowed</h2><ul><li>Your own startup, brand, product, service or project.</li><li>Honest descriptions, prices and offers.</li><li>Links to your own site, store and socials.</li></ul>
<h2>Not allowed</h2><ul><li>Another company's name, logo or trademark without its written permission.</li><li>Scams, fake reviews, fake discounts, pyramid schemes, gambling, weapons, drugs, adult content.</li><li>Hate, harassment or threats.</li><li>Malware or links that trick people.</li><li>Fake urgency: countdowns or "only 2 left" claims that are not true.</li></ul>
<h2>What happens</h2><p>We may hide content, archive an HQ or close an account. Paid time is not refunded when content breaks these rules. You can appeal by email to ${mail}.</p>`,
    },
  };
}
