'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function CreateAccountPage() {
  // Backend to save users
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('Creating account...');
    setIsSubmitting(true);

    try {
      // FIX 1: Point to /api/signup instead of /api/page
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ firstName, lastName, email }),
      });
      if (res.ok) {
        setStatus('Account created successfully!');
        setFirstName('');
        setLastName('');
        setEmail('');
      } else {
        const data = await res.json();
        setStatus(data.error || data.message || 'An error occurred. Please try again.');
      }
    } catch (error) {
      setStatus((error as Error).message || 'An error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Frontend for the create account page
  return (
    <div className="bg-blue-400 min-h-screen">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white px-4 py-3 flex items-center justify-between relative">
        {/* Left side spacer */}
        <div className="w-8"></div>

        {/* Logo and name */}
        <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
          Dr. No's
        </h1>

        {/* Right side placeholder for future cart icon */}
        <div className="w-8 flex justify-end">
          {/* Cart icon will go here later */}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2">
        {/* Header for Create Account*/}
        <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight">
          Create Account
        </h2>

        {/* Status Message */}
        {status && (
          <p className="text-[#1b2a4a] text-sm font-semibold bg-blue-300 p-2 rounded-md text-center">
            {status}
          </p>
        )}

        {/* FIX 2: Wrap fields & submit button in a form element */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Field for First Name */}
          <div className="space-y-1 pt-1">
            <label className="block text-xs font-semibold text-[#1b2a4a]">
              First Name
            </label>
            <input
              type="text"
              required
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] placeholder:text-[#1b2a4a]"
              placeholder="First Name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>

          {/* Field for Last Name */}
          <div className="space-y-1 pt-1">
            <label className="block text-xs font-semibold text-[#1b2a4a]">
              Last Name
            </label>
            <input
              type="text"
              required
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] placeholder:text-[#1b2a4a]"
              placeholder="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>

          {/* Field for Email */}
          <div className="space-y-1 pt-1">
            <label className="block text-xs font-semibold text-[#1b2a4a]">
              Email
            </label>
            <input
              type="email"
              required
              className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] placeholder:text-[#1b2a4a]"
              placeholder="name@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Submit button for create account */}
          <button
            type="submit"
            className="w-full bg-red-600 text-white font-bold py-2 px-4 rounded-md hover:bg-red-500 transition-colors duration-300 disabled:opacity-50"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        {/* Subtext for create account button */}
        <p className="text-[#1b2a4a] text-sm font-medium leading-normal">
          By creating an account, you agree that Dr. No's may use your email to send and receive updates pertaining to order and account information.
        </p>

        {/* Button if you already have account and misclicked */}
        <div className="pt-0 text-center">
          <Link 
            href="/"
            className="text-[#1b2a4a] font-semibold text-sm hover:underline focus:outline-none transition-colors inline-block"
          >
            Already have an account? Sign In here!
          </Link>
        </div>
      </main>
    </div>
  );
}