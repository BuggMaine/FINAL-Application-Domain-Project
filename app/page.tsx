'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function Home() {
  const [email, setEmail] = useState('');
  const router = useRouter();

  useEffect(() => {
    // If an email is already saved in this session, automatically send them to the menu
    const savedEmail = sessionStorage.getItem('userEmail');
    if (savedEmail) {
      router.push('/mainMenu');
    }
  }, [router]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    // Save email to session and navigate to menu
    sessionStorage.setItem('userEmail', email);
    router.push('/mainMenu');
  };

  return (
    <div className="bg-blue-400 min-h-screen">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white px-4 py-3 flex items-center justify-between relative">
        <div className="w-8"></div>
        <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
          Dr. No's
        </h1>
        <div className="w-8"></div>
      </header>

      {/* Main Content Area */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2">
        <form onSubmit={handleSubmit} className="space-y-4">
          <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight text-center">
            Welcome to Dr. No's Comics and Games SuperStore
          </h2>

          <p className="text-[#1b2a4a] text-sm font-medium leading-normal text-center">
            Just enter your email to begin your order. No sign up required!
          </p>

          <div className="space-y-1 pt-1">
            <label className="block text-xs font-semibold text-[#1b2a4a]">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1b2a4a]"
              placeholder="name@email.com"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-red-600 text-white font-bold py-2 px-4 rounded-md hover:bg-red-500 transition-colors duration-300"
          >
            Begin Order
          </button>

          <p className="text-[#1b2a4a] text-sm font-medium leading-normal text-center">
            By signing in, you agree Dr. No's may use your email to send and receive updates pertaining to order and account information.
          </p>
        </form>
      </main>
    </div>
  );
}