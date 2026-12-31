import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  HeartHandshake,
  Leaf,
  Mail,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Ticket,
  Users,
  UtensilsCrossed,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { EVENT_CONFIG } from './config';
import { AdminDashboard } from './components/AdminDashboard';
import {
  fetchSeatStatus,
  RegistrationPayload,
  RegistrationResponse,
  SeatStatus,
  submitRegistration,
} from './api';

interface CountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

function computeCountdown(): CountdownState {
  const target = new Date('2027-01-24T12:00:00Z').getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    started: false,
  };
}

function downloadIcs() {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Green Shelter Society UK//Baganider Mezban 2027//EN',
    'BEGIN:VEVENT',
    'DTSTART:20270124T120000Z',
    'DTEND:20270124T200000Z',
    'SUMMARY:বাগানীদের মেজবান ২০২৭ — BGS (Green Shelter Society UK)',
    'DESCRIPTION:বাগানীদের আনন্দময় মিলনমেলা ও ঐতিহ্যবাহী মেজবান। Contact: info@greenshelter.org.uk',
    'LOCATION:The Howard Memorial Hall, 72 Woodside, Wigmore, Gillingham, Kent, ME8 0PN, United Kingdom',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'baganider-mezban-2027.ics';
  a.click();
  URL.revokeObjectURL(url);
}

const CONFETTI_COLORS = ['#D92626', '#F59E0B', '#15803D', '#FACC15', '#EA580C', '#22C55E'];

export const App: React.FC = () => {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.hash === '#admin' || window.location.pathname === '/admin'
  );
  const [countdown, setCountdown] = useState<CountdownState>(computeCountdown);
  const [seatStatus, setSeatStatus] = useState<SeatStatus>({
    totalSeats: EVENT_CONFIG.totalSeats,
    seatsBooked: 0,
    seatsRemaining: EVENT_CONFIG.totalSeats,
    registrationsCount: 0,
    source: EVENT_CONFIG.appsScriptUrl ? 'live' : 'local-preview',
  });
  const [loadingSeats, setLoadingSeats] = useState(true);
  const [seatError, setSeatError] = useState<string | null>(null);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [town, setTown] = useState('');
  const [facebookId, setFacebookId] = useState('');
  const [phone, setPhone] = useState('');
  const [isBgsMember, setIsBgsMember] = useState<'Yes' | 'No'>('Yes');
  const [guestsAge5Plus, setGuestsAge5Plus] = useState(1);
  const [guestsUnder5, setGuestsUnder5] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Pending'>('Paid');
  const [paymentReference, setPaymentReference] = useState('');
  const [payerBankName, setPayerBankName] = useState('');
  const [payerAccountName, setPayerAccountName] = useState('');
  const [notes, setNotes] = useState('');

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    res: RegistrationResponse;
    payload: RegistrationPayload;
  } | null>(null);

  useEffect(() => {
    const onHash = () =>
      setIsAdminRoute(window.location.hash === '#admin' || window.location.pathname === '/admin');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCountdown(computeCountdown()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadSeats = useCallback(async () => {
    setLoadingSeats(true);
    setSeatError(null);
    try {
      const status = await fetchSeatStatus();
      setSeatStatus(status);
    } catch (err) {
      setSeatError(err instanceof Error ? err.message : 'Unable to fetch seat availability.');
    } finally {
      setLoadingSeats(false);
    }
  }, []);

  useEffect(() => {
    loadSeats();
  }, [loadSeats]);

  const totalFee = guestsAge5Plus * EVENT_CONFIG.feePerPersonGbp;
  const requestedSeats = guestsAge5Plus + guestsUnder5;
  const isFull = seatStatus.seatsRemaining <= 0;
  const exceedsSeats = requestedSeats > seatStatus.seatsRemaining;
  const bookedPercent = Math.min(
    100,
    Math.round((seatStatus.seatsBooked / Math.max(1, seatStatus.totalSeats)) * 100)
  );

  const suggestedRef = useMemo(() => {
    const countCode =
      guestsUnder5 > 0 ? `${guestsAge5Plus}A${guestsUnder5}C` : `${guestsAge5Plus}A`;
    const firstWord = fullName
      .trim()
      .split(/\s+/)[0]
      ?.toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 10);
    return firstWord ? `${countCode}-${firstWord}` : `${countCode}-NAME`;
  }, [fullName, guestsAge5Plus, guestsUnder5]);

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!fullName.trim() || !town.trim() || !facebookId.trim()) {
      setSubmitError('অনুগ্রহ করে আপনার নাম, শহর এবং ফেসবুক আইডি পূরণ করুন।');
      return;
    }
    if (paymentStatus === 'Paid' && (!paymentReference.trim() || !payerBankName.trim() || !payerAccountName.trim())) {
      setSubmitError('পেমেন্ট করে থাকলে কোন ব্যাংক থেকে পাঠিয়েছেন, অ্যাকাউন্টের নাম এবং Payment Reference পূরণ করুন।');
      return;
    }
    if (exceedsSeats) {
      setSubmitError(`দুঃখিত! বর্তমানে মাত্র ${seatStatus.seatsRemaining}টি আসন বাকি আছে।`);
      return;
    }

    const payload: RegistrationPayload = {
      fullName: fullName.trim(),
      town: town.trim(),
      facebookId: facebookId.trim(),
      phone: phone.trim(),
      isBgsMember,
      guestsAge5Plus,
      guestsUnder5,
      totalFeeGbp: totalFee,
      paymentStatus,
      paymentReference: paymentReference.trim(),
      payerBankName: payerBankName.trim(),
      payerAccountName: payerAccountName.trim(),
      notes: notes.trim(),
    };

    setSubmitting(true);
    try {
      const res = await submitRegistration(payload);
      setSeatStatus((prev) => ({
        ...prev,
        seatsBooked: res.seatsBooked,
        seatsRemaining: res.seatsRemaining,
        registrationsCount: prev.registrationsCount + 1,
      }));
      setConfirmation({ res, payload });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'রেজিস্ট্রেশন সম্পন্ন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setConfirmation(null);
    setFullName('');
    setTown('');
    setFacebookId('');
    setPhone('');
    setGuestsAge5Plus(1);
    setGuestsUnder5(0);
    setPaymentStatus('Paid');
    setPaymentReference('');
    setPayerBankName('');
    setPayerAccountName('');
    setNotes('');
    setSubmitError(null);
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}`;

  const handleShareEvent = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedField('share');
      window.setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Fallback for older browsers
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedField('share');
      window.setTimeout(() => setCopiedField(null), 2200);
    }
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(
      `বাগানীদের মেজবান ২০২৭ (Green Shelter Society UK)!\nতারিখ: ২৪ জানুয়ারি ২০২৭, দুপুর ১২টা–রাত ৮টা\nস্থান: The Howard Memorial Hall, Kent (ME8 0PN)\nসীমিত আসন (২০০টি) — এখনই রেজিস্ট্রেশন করুন: ${shareUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="page-wrapper">
      {/* Festive Pandal Marigold & Fairy-Light Toran Header */}
      <div className="festive-toran" aria-hidden="true">
        <div className="fairy-wire" />
        <div className="garland-row">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="garland-swag" style={{ animationDelay: `${i * 0.18}s` }}>
              <span className="marigold-dot" />
              <span className="leaf-pendant" />
            </div>
          ))}
        </div>
      </div>

      {/* Floating ambient botanical leaves & warm spice embers */}
      <div className="ambient-layer" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, i) => (
          <span
            key={i}
            className={`floating-particle ${i % 2 === 0 ? 'particle-leaf' : 'particle-ember'}`}
            style={{
              left: `${6 + i * 9.5}%`,
              animationDuration: `${11 + (i % 5) * 3}s`,
              animationDelay: `${(i % 4) * 1.8}s`,
            }}
          />
        ))}
      </div>

      <main className="container">
        {/* Top Org Pill */}
        <div className="top-badge-row">
          <span className="org-pill">
            <Leaf size={15} /> {EVENT_CONFIG.orgName} · Fight For Green
          </span>
          {seatStatus.source === 'local-preview' && (
            <span className="preview-pill" title="Connect Google Apps Script URL in src/config.ts for live shared sheet">
              <Sparkles size={13} /> Preview Mode (Local)
            </span>
          )}
        </div>

        {/* Main Content or Admin Dashboard */}
        {isAdminRoute ? (
          <AdminDashboard
            onBack={() => {
              window.location.hash = '';
              setIsAdminRoute(false);
              loadSeats();
            }}
          />
        ) : confirmation ? (
          <section className="confirmation-card">
            <div className="confetti-burst" aria-hidden="true">
              {Array.from({ length: 24 }).map((_, i) => (
                <span
                  key={i}
                  className="confetti-piece"
                  style={{
                    backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    left: `${(i * 4.2) % 100}%`,
                    animationDelay: `${(i % 6) * 0.12}s`,
                  }}
                />
              ))}
            </div>

            <div className="confirm-icon">
              <CheckCircle2 size={44} />
            </div>
            <h1>রেজিস্ট্রেশন সফল হয়েছে!</h1>
            <p className="confirm-sub">
              স্বাগতম, <strong>{confirmation.payload.fullName}</strong>! বাগানীদের মেজবান ২০২৭-এ আপনার
              আসন সংরক্ষিত হয়েছে।
            </p>

            <div className="pass-ticket">
              <div className="pass-header">
                <span>
                  <Ticket size={16} /> DIGITAL MEZBAN PASS
                </span>
                <strong className="booking-id">{confirmation.res.bookingId}</strong>
              </div>
              <div className="pass-grid">
                <div>
                  <small>অতিথি (৫+ বছর)</small>
                  <strong>{confirmation.payload.guestsAge5Plus} জন</strong>
                </div>
                <div>
                  <small>শিশু (৫ বছরের নিচে)</small>
                  <strong>{confirmation.payload.guestsUnder5} জন</strong>
                </div>
                <div>
                  <small>মোট ফি</small>
                  <strong>£{confirmation.payload.totalFeeGbp}</strong>
                </div>
                <div>
                  <small>পেমেন্ট স্ট্যাটাস</small>
                  <strong
                    className={
                      confirmation.payload.paymentStatus === 'Paid' ? 'text-green' : 'text-amber'
                    }
                  >
                    {confirmation.payload.paymentStatus === 'Paid'
                      ? `Paid (${confirmation.payload.paymentReference})`
                      : 'Pending Transfer'}
                  </strong>
                </div>
              </div>
              <div className="pass-footer">
                <span>
                  <Calendar size={14} /> {EVENT_CONFIG.dateBn} · {EVENT_CONFIG.timeEn}
                </span>
                <span>
                  <MapPin size={14} /> {EVENT_CONFIG.venueName}, ME8 0PN
                </span>
              </div>
            </div>

            {confirmation.payload.paymentStatus === 'Pending' && (
              <div className="pending-reminder">
                <AlertCircle size={18} />
                <div>
                  <strong>পেমেন্ট রিমাইন্ডার:</strong> অনুগ্রহ করে <strong>£{confirmation.payload.totalFeeGbp}</strong>{' '}
                  ট্রান্সফার করুন (Account: <code>{EVENT_CONFIG.bank.accountNumber}</code>, Sort
                  Code: <code>{EVENT_CONFIG.bank.sortCode}</code>, Ref:{' '}
                  <code>{confirmation.payload.paymentReference || suggestedRef}</code>)।
                </div>
              </div>
            )}

            <div className="confirm-actions">
              <button type="button" className="btn-primary" onClick={downloadIcs}>
                <Calendar size={16} /> Add to Calendar (.ics)
              </button>
              <button type="button" className="btn-whatsapp" onClick={shareWhatsApp}>
                <Share2 size={16} /> Share on WhatsApp
              </button>
              <button type="button" className="btn-outline" onClick={handleReset}>
                আরেকটি রেজিস্ট্রেশন করুন
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Hero Section: Poster + Mezban Story + Live 200-Seat Meter */}
            <section className="hero-grid">
              <div className="hero-content">
                <div className="kicker-tag">
                  <Flame size={15} /> ঐতিহ্যবাহী মেজবান ও বাগানীদের মিলনমেলা
                </div>
                <h1 className="hero-title">
                  {EVENT_CONFIG.titleBn} <span className="year-badge">২০২৭</span>
                </h1>
                <p className="hero-tagline">{EVENT_CONFIG.taglineBn}</p>

                <p className="hero-story">
                  আপনি কি একজন <strong>BGSian</strong>? আসুন, পরিচিত হই, গল্প করি, বাগান করার
                  অভিজ্ঞতা ও আনন্দ ভাগাভাগি করি এবং একসঙ্গে উপভোগ করি ঐতিহ্যবাহী{' '}
                  <strong>মেজবানি ভোজ</strong>। এটি শুধু একটি খাবারের আয়োজন নয়—বাগানীদের মধ্যে
                  বন্ধুত্ব, সম্প্রীতি ও ভ্রাতৃত্বের বন্ধন আরও দৃঢ় করার একটি আনন্দময় উৎসব।
                </p>

                {/* Date & Venue Pills */}
                <div className="event-meta-cards">
                  <div className="meta-card">
                    <Calendar size={20} className="meta-icon icon-crimson" />
                    <div>
                      <strong>{EVENT_CONFIG.dateBn}</strong>
                      <span>
                        <Clock size={12} /> {EVENT_CONFIG.timeBn} ({EVENT_CONFIG.timeEn})
                      </span>
                    </div>
                  </div>
                  <a
                    className="meta-card meta-link"
                    href={EVENT_CONFIG.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin size={20} className="meta-icon icon-green" />
                    <div>
                      <strong>{EVENT_CONFIG.venueName}</strong>
                      <span>72 Woodside, Wigmore, Gillingham, Kent, ME8 0PN ↗</span>
                    </div>
                  </a>
                </div>

                {/* Live Countdown */}
                {!countdown.started && (
                  <div className="countdown-strip" aria-label="Event countdown">
                    <div className="cd-box">
                      <strong>{countdown.days}</strong>
                      <span>Days</span>
                    </div>
                    <div className="cd-box">
                      <strong>{String(countdown.hours).padStart(2, '0')}</strong>
                      <span>Hours</span>
                    </div>
                    <div className="cd-box">
                      <strong>{String(countdown.minutes).padStart(2, '0')}</strong>
                      <span>Mins</span>
                    </div>
                    <div className="cd-box">
                      <strong>{String(countdown.seconds).padStart(2, '0')}</strong>
                      <span>Secs</span>
                    </div>
                  </div>
                )}

                {/* LIVE 200-SEAT AVAILABILITY WIDGET */}
                <div className={`seat-meter-card ${isFull ? 'is-full' : ''}`}>
                  <div className="seat-meter-top">
                    <div className="seat-headline">
                      <span className="live-dot" />
                      <div>
                        <span className="seat-big-num">
                          {loadingSeats ? '...' : seatStatus.seatsRemaining}
                        </span>
                        <span className="seat-of"> / {seatStatus.totalSeats} আসন বাকি আছে</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="refresh-btn"
                      onClick={loadSeats}
                      disabled={loadingSeats}
                      title="Refresh live seat count"
                    >
                      <RefreshCw size={14} className={loadingSeats ? 'spin' : ''} /> Live
                    </button>
                  </div>

                  <div className="seat-bar-track">
                    <div
                      className={`seat-bar-fill ${
                        bookedPercent >= 85
                          ? 'bar-urgent'
                          : bookedPercent >= 50
                          ? 'bar-warm'
                          : 'bar-green'
                      }`}
                      style={{ width: `${Math.max(4, bookedPercent)}%` }}
                    />
                  </div>

                  <div className="seat-meter-foot">
                    <span>
                      <Users size={13} /> বুক হয়েছে: <strong>{seatStatus.seatsBooked} জন</strong>
                    </span>
                    <span>
                      {isFull
                        ? 'সব আসন পূর্ণ হয়ে গেছে!'
                        : seatStatus.seatsRemaining <= 30
                        ? '🔥 দ্রুত শেষ হচ্ছে — এখনই বুক করুন!'
                        : 'আসন সংখ্যা সীমিত (সর্বোচ্চ ২০০ জন)'}
                    </span>
                  </div>
                  {seatError && <p className="seat-error-msg">{seatError}</p>}
                </div>
              </div>

              {/* Event Poster Showcase */}
              <div className="poster-frame">
                <div className="poster-glow" aria-hidden="true" />
                <img
                  src="./poster.jpg"
                  alt="বাগানীদের মেজবান ২০২৭ — Green Shelter Society UK Poster"
                  className="poster-img"
                />
                <div className="poster-actions">
                  <button type="button" className="chip-btn" onClick={downloadIcs}>
                    <Calendar size={14} /> Save Date
                  </button>
                  <button type="button" className="chip-btn" onClick={handleShareEvent}>
                    {copiedField === 'share' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'share' ? 'Link Copied!' : 'Copy Link'}
                  </button>
                  <button type="button" className="chip-btn" onClick={shareWhatsApp}>
                    <Share2 size={14} /> WhatsApp
                  </button>
                </div>
              </div>
            </section>

            {/* Mezban Festive Experience Strip with Animated Steam */}
            <section className="feast-strip" aria-label="Mezban Highlights">
              <div className="feast-card">
                <div className="feast-icon-wrap steam-wrap">
                  <span className="steam s1" />
                  <span className="steam s2" />
                  <span className="steam s3" />
                  <UtensilsCrossed size={22} />
                </div>
                <h3>ঐতিহ্যবাহী মেজবানি ভোজ</h3>
                <p>চট্টগ্রামের ঐতিহ্যবাহী মেজবানি মাংস, চনার ডাল ও সাদা ভাতের প্রাণবন্ত আয়োজন।</p>
              </div>

              <div className="feast-card">
                <div className="feast-icon-wrap icon-leaf-bg">
                  <Leaf size={22} />
                </div>
                <h3>বাগানীদের আড্ডা ও অভিজ্ঞতা</h3>
                <p>ইউকে-তে বাগান করা, দেশীয় সবজি ও ফুলের গাছ নিয়ে গল্প ও পরামর্শ বিনিময়।</p>
              </div>

              <div className="feast-card">
                <div className="feast-icon-wrap icon-warm-bg">
                  <HeartHandshake size={22} />
                </div>
                <h3>ভ্রাতৃত্ব ও মিলনমেলা</h3>
                <p>পরিবার-পরিজন ও BGSian বন্ধুদের সাথে সারা দিনব্যাপী আনন্দঘন আড্ডা।</p>
              </div>
            </section>

            {/* Registration + Bank Transfer Section */}
            <section className="reg-grid" id="register">
              {/* Left: Bank Transfer & Fee Info */}
              <aside className="bank-panel">
                <div className="panel-header">
                  <h2>রেজিস্ট্রেশন ফি ও ব্যাংক তথ্য</h2>
                  <p>
                    জনপ্রতি ন্যূনতম <strong>£৫</strong> (৫ বছরের বেশি বয়সী সবার জন্য প্রযোজ্য; ৫
                    বছরের নিচে ফ্রি)।
                  </p>
                </div>

                {/* Live Fee Summary Box */}
                <div className="fee-summary-box">
                  <div>
                    <span className="fee-label">আপনার মোট রেজিস্ট্রেশন ফি</span>
                    <div className="fee-calc">
                      {guestsAge5Plus} জন (৫+) × £{EVENT_CONFIG.feePerPersonGbp}
                      {guestsUnder5 > 0 ? ` + ${guestsUnder5} শিশু (ফ্রি)` : ''}
                    </div>
                  </div>
                  <div className="fee-amount">£{totalFee}</div>
                </div>

                {/* Bank Details with One-Tap Copy */}
                <div className="bank-details-list">
                  <div className="bank-row">
                    <div>
                      <small>Account Name</small>
                      <strong>{EVENT_CONFIG.bank.accountName}</strong>
                    </div>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleCopy('name', EVENT_CONFIG.bank.accountName)}
                    >
                      {copiedField === 'name' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedField === 'name' ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <div className="bank-row">
                    <div>
                      <small>Account Number</small>
                      <strong className="mono">{EVENT_CONFIG.bank.accountNumber}</strong>
                    </div>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleCopy('acc', EVENT_CONFIG.bank.accountNumber)}
                    >
                      {copiedField === 'acc' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedField === 'acc' ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <div className="bank-row">
                    <div>
                      <small>Sort Code</small>
                      <strong className="mono">{EVENT_CONFIG.bank.sortCode}</strong>
                    </div>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleCopy('sort', EVENT_CONFIG.bank.sortCode)}
                    >
                      {copiedField === 'sort' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedField === 'sort' ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <div className="bank-row bank-row-ref">
                    <div>
                      <small>
                        Suggested Reference ({guestsAge5Plus}A = 5+ yrs
                        {guestsUnder5 > 0 ? `, ${guestsUnder5}C = <5 yrs` : ''})
                      </small>
                      <strong className="mono">{suggestedRef}</strong>
                    </div>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleCopy('ref', suggestedRef)}
                    >
                      {copiedField === 'ref' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedField === 'ref' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="contact-box">
                  <Mail size={16} />
                  <span>
                    যোগাযোগ ও জিজ্ঞাসা:{' '}
                    <a href={`mailto:${EVENT_CONFIG.contactEmail}`}>{EVENT_CONFIG.contactEmail}</a>
                  </span>
                </div>
              </aside>

              {/* Right: Interactive Registration Form */}
              <form className="reg-form-card" onSubmit={handleSubmit}>
                <div className="panel-header">
                  <h2>অনলাইন রেজিস্ট্রেশন ফর্ম</h2>
                  <p>আপনার আসন নিশ্চিত করতে নিচের তথ্যগুলো সঠিকভাবে পূরণ করুন।</p>
                </div>

                {submitError && (
                  <div className="error-alert" role="alert">
                    <AlertCircle size={16} />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="form-grid-2">
                  <label className="input-group">
                    <span>
                      আপনার নাম / Full Name <em className="req">*</em>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Tariqul Islam"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </label>

                  <label className="input-group">
                    <span>
                      শহর / Town <em className="req">*</em>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Gillingham / East London"
                      value={town}
                      onChange={(e) => setTown(e.target.value)}
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <label className="input-group">
                    <span>
                      ফেসবুক আইডি / Facebook Name <em className="req">*</em>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="Your Facebook profile name or link"
                      value={facebookId}
                      onChange={(e) => setFacebookId(e.target.value)}
                    />
                  </label>

                  <label className="input-group">
                    <span>ফোন / WhatsApp (Optional)</span>
                    <input
                      type="tel"
                      placeholder="e.g. 07XXX XXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </label>
                </div>

                {/* BGS Facebook Member */}
                <div className="input-group">
                  <span>
                    Are you in our BGS Facebook page / group? <em className="req">*</em>
                  </span>
                  <div className="choice-row">
                    <button
                      type="button"
                      className={`choice-btn ${isBgsMember === 'Yes' ? 'selected' : ''}`}
                      onClick={() => setIsBgsMember('Yes')}
                    >
                      <Check size={15} /> হ্যাঁ, আমি যুক্ত আছি (Yes)
                    </button>
                    <button
                      type="button"
                      className={`choice-btn ${isBgsMember === 'No' ? 'selected' : ''}`}
                      onClick={() => setIsBgsMember('No')}
                    >
                      এখনও যুক্ত হইনি (Not yet)
                    </button>
                  </div>
                </div>

                {/* Guest Steppers */}
                <div className="steppers-grid">
                  <div className="stepper-box">
                    <div>
                      <strong>অতিথি (৫+ বছর) · £৫ / জন</strong>
                      <small>Anyone above 5 years (£5 each)</small>
                    </div>
                    <div className="stepper-controls">
                      <button
                        type="button"
                        onClick={() => setGuestsAge5Plus((n) => Math.max(1, n - 1))}
                        aria-label="Decrease guests 5+"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="stepper-val">{guestsAge5Plus}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setGuestsAge5Plus((n) =>
                            Math.min(Math.max(1, seatStatus.seatsRemaining - guestsUnder5), n + 1)
                          )
                        }
                        aria-label="Increase guests 5+"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="stepper-box">
                    <div>
                      <strong>শিশু (৫ বছরের নিচে) · ফ্রি</strong>
                      <small>Children under 5 years (Free)</small>
                    </div>
                    <div className="stepper-controls">
                      <button
                        type="button"
                        onClick={() => setGuestsUnder5((n) => Math.max(0, n - 1))}
                        aria-label="Decrease children under 5"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="stepper-val">{guestsUnder5}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setGuestsUnder5((n) =>
                            Math.min(Math.max(0, seatStatus.seatsRemaining - guestsAge5Plus), n + 1)
                          )
                        }
                        aria-label="Increase children under 5"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Payment Status */}
                <div className="input-group">
                  <span>
                    Have you paid your £{totalFee} registration fee? (পেমেন্ট স্ট্যাটাস){' '}
                    <em className="req">*</em>
                  </span>
                  <div className="choice-row">
                    <button
                      type="button"
                      className={`choice-btn ${paymentStatus === 'Paid' ? 'selected' : ''}`}
                      onClick={() => setPaymentStatus('Paid')}
                    >
                      <CheckCircle2 size={15} /> হ্যাঁ, পেমেন্ট করেছি (Paid)
                    </button>
                    <button
                      type="button"
                      className={`choice-btn ${paymentStatus === 'Pending' ? 'selected-amber' : ''}`}
                      onClick={() => setPaymentStatus('Pending')}
                    >
                      <Clock size={15} /> শীঘ্রই পাঠাবো (Will pay shortly)
                    </button>
                  </div>
                </div>

                {/* Sender Bank & Account Name (shown when Paid) */}
                {paymentStatus === 'Paid' && (
                  <div className="form-grid-2">
                    <label className="input-group">
                      <span>
                        কোন ব্যাংক থেকে পাঠিয়েছেন / Your Bank <em className="req">*</em>
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Barclays, Monzo, Lloyds, HSBC"
                        value={payerBankName}
                        onChange={(e) => setPayerBankName(e.target.value)}
                      />
                    </label>

                    <label className="input-group">
                      <span>
                        অ্যাকাউন্টের নাম / Sender Account Name <em className="req">*</em>
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="Name on the bank account used"
                        value={payerAccountName}
                        onChange={(e) => setPayerAccountName(e.target.value)}
                      />
                    </label>
                  </div>
                )}

                {/* Payment Reference */}
                <label className="input-group">
                  <div className="label-row">
                    <span>
                      পেমেন্ট রেফারেন্স / Payment Reference{' '}
                      {paymentStatus === 'Paid' ? <em className="req">*</em> : '(Optional)'}
                    </span>
                    <button
                      type="button"
                      className="use-ref-btn"
                      onClick={() => setPaymentReference(suggestedRef)}
                    >
                      Use &ldquo;{suggestedRef}&rdquo;
                    </button>
                  </div>
                  <input
                    type="text"
                    required={paymentStatus === 'Paid'}
                    placeholder={
                      paymentStatus === 'Paid'
                        ? `e.g. ${suggestedRef} (ব্যাংক ট্রান্সফারে দেওয়া রেফারেন্স)`
                        : `e.g. ${suggestedRef} (পেমেন্ট করার সময় যে রেফারেন্স ব্যবহার করবেন)`
                    }
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                  />
                </label>

                <label className="input-group">
                  <span>অতিরিক্ত মন্তব্য / Notes (Optional)</span>
                  <textarea
                    rows={2}
                    placeholder="যেকোনো প্রশ্ন বা বিশেষ অনুরোধ থাকলে লিখুন..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>

                <button
                  type="submit"
                  className="btn-submit"
                  disabled={submitting || isFull || exceedsSeats}
                >
                  {submitting
                    ? 'রেজিস্ট্রেশন জমা হচ্ছে...'
                    : isFull
                    ? 'সব ২০০টি আসন পূর্ণ হয়ে গেছে'
                    : `আসন নিশ্চিত করুন (${requestedSeats} জন · £${totalFee})`}
                </button>
              </form>
            </section>
          </>
        )}

        <footer className="site-footer">
          <p>
            <strong>{EVENT_CONFIG.orgName}</strong> · বাগানীদের মেজবান ২০২৭ ·{' '}
            <a href={`mailto:${EVENT_CONFIG.contactEmail}`}>{EVENT_CONFIG.contactEmail}</a> ·{' '}
            <button
              type="button"
              className="footer-admin-btn"
              onClick={() => {
                window.location.hash = 'admin';
                setIsAdminRoute(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Lock size={12} /> Organizer Admin
            </button>
          </p>
        </footer>
      </main>
    </div>
  );
};
