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

  //Main page assets including background, colors, buttons, headers, subtext, and others
  return (
    <div className="bg-blue-400 min-h-screen flex flex-col">
     <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white py-4 px-3 shadow-md">
       <div className="flex items-center justify-between relative h-12">
        <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
          <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
        </h1>
        </div>
      </header>

      <main className="p-5 max-w-md mx-auto text-center space-y-4 mt-2">
        <form onSubmit={handleSubmit} className="space-y-4">
          <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight text-center">
            Welcome to Dr. No's Comics and Games SuperStore
          </h2>

          <p className="text-[#1b2a4a] text-sm font-medium leading-normal text-center">
            Just enter your email to begin your order. No sign up required!
          </p>

          <div className="space-y-1 pt-1">
            <label className="block text-xs font-semibold text-[#1b2a4a]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]"
              placeholder="name@email.com"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-red-600 text-white font-bold py-2 px-4 rounded-md hover:bg-red-500 transition-colors duration-300 cursor-pointer"
          >
            Begin Order
          </button>
          <p className="text-center text-xs text-slate-500">
            By clicking this button, you agree that Dr. No's Comics and Games SuperStore may use your email to send and receive notifications regarding your order.
          </p>
        </form>
      </main>
    </div>
  );
}