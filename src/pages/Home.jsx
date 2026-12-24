import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Navbar, {  } from '../components/Navbar';
import { useChat } from '../hooks/useChat';
import { Hero } from '../components/home/Hero.jsx';
import { Providers } from '../components/home/Providers.jsx';
import { HowItWorks } from '../components/home/HowItWorks.jsx';
import { Features } from '../components/home/Features.jsx';
import { Footer } from '../components/home/Footer.jsx';

export default function Home() {
  const { providers } = useChat();
  const isReady = (id) => providers.find((p) => p.id === id)?.configured;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper text-ink">
      {/* Hero background: the banner's grid and one soft indigo light */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[760px] overflow-hidden" aria-hidden="true">
        <div className="grid-field absolute inset-0" />
        <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-accent/10 blur-3xl" />
      </div>

      <Navbar />

      {/* Hero */}
      <Hero />

      {/* Providers */}
      <Providers isReady={isReady} />

      {/* How cited answers work */}
      <HowItWorks />

      {/* Features */}
      <Features />

      {/* Closing call to action */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#1f2059] px-6 py-14 text-center text-white sm:px-12">
          <div
            className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:40px_40px]"
            aria-hidden="true"
          />
          <div className="relative">
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Bring a question and a file.</h2>
            <p className="mx-auto mt-3 max-w-lg text-base leading-7 text-white/75">
              Start with any provider. You can switch models in the middle of a conversation.
            </p>
            <Link to="/chat" className="btn mt-8 bg-white px-5 py-3 text-[#151635] hover:bg-white/90">
              Open the chat
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <Footer />
    </div>
  );
}
