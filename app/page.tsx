// This is the login page for the application. Holds the login email and routes to main menu.
'use client';

import { useState, useEffect } from 'react'; // React hooks for state and side effects
import { useRouter } from 'next/navigation'; // Next.js router for navigation
import { getCatalogFromCSV, getFeaturedFromCSV } from '@/app/data/catalog'; // Function to fetch catalog from CSV
import { withBase } from '@/app/lib/paths';

export default function Home() {
  const [email, setEmail] = useState('');
  const router = useRouter();

  useEffect(() => {
    const savedEmail = sessionStorage.getItem('userEmail'); // Check if the user has already entered their email in a previous session
    if (savedEmail) { // If a saved email exists, redirect to the main menu
      router.push('/mainMenu');
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => { // Handle the form submission when the user enters their email
    e.preventDefault();
    if (!email) return;

    try {
      // Fetch live catalog and featured items (falls back to 4 random items if featured.csv is missing)
      const fullCatalog = await getCatalogFromCSV();
      const featured = await getFeaturedFromCSV(fullCatalog);

      sessionStorage.setItem('featuredItems', JSON.stringify(featured)); // Store the featured items in session storage
      sessionStorage.setItem('userEmail', email); // Store the user's email in session storage
      window.dispatchEvent(new Event('user-auth-changed')); // Dispatch an event to notify other parts of the app that the user's authentication status has changed
      router.push('/mainMenu'); // Redirect the user to the main menu after successful submission
    } catch (err) {
      console.error('Error loading CSV for session:', err); // Log the error if CSV loading fails
    }
  };

  // Main page assets including background, colors, buttons, headers, subtext, and others
  return (
    <div className="bg-blue-400 min-h-screen flex flex-col">
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white py-4 md:py-5 px-3 md:px-6 shadow-md">
        <div className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto flex items-center justify-center relative h-12 md:h-14">
          <h1 className="font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBase('/DRNOSlogo.png')}
              alt="Dr. No's Comics and Games SuperStore Logo"
              className="h-12 md:h-14 inline-block"
            />
          </h1>
        </div>
      </header>

      <main className="flex-1 flex items-start md:items-center justify-center p-5 md:p-8">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md md:max-w-lg text-center space-y-4 md:space-y-5 mt-2 md:mt-0 bg-white rounded-2xl p-6 md:p-8 shadow-md md:shadow-lg border border-slate-200"
        >
          <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a] tracking-tight text-center">
            Welcome to Dr. No&apos;s Comics and Games SuperStore
          </h2>

          <p className="text-[#1b2a4a] text-sm md:text-base font-medium leading-relaxed text-center">
            Just enter your email to begin your order. No sign up required!
          </p>

          <div className="space-y-1.5 pt-1 text-left">
            <label htmlFor="login-email" className="block text-xs md:text-sm font-semibold text-[#1b2a4a]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 md:p-2.5 text-[#1b2a4a] md:text-base focus:outline-none focus:ring-2 focus:ring-amber-400"
              placeholder="name@email.com"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-red-600 text-white font-bold py-2.5 px-4 rounded-md hover:bg-red-500 transition-colors duration-300 cursor-pointer md:text-base shadow-sm"
          >
            Begin Order
          </button>

          <p className="text-center text-xs text-slate-600 leading-relaxed">
            By clicking this button, you agree that Dr. No&apos;s Comics and Games SuperStore may use your email to send and receive notifications regarding your order.
          </p>
        </form>
      </main>
    </div>
  );
}