'use client';
import Link from 'next/link';

export default function Home() {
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
        {/* Header for Sign in*/}
        <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight">
          Sign In
        </h2>

      {/* Subtext for email sign in*/}
        <p className="text-[#1b2a4a] text-sm font-medium leading-normal">
          Enter your email to sign in.
        </p>

        <div className="space-y-1 pt-1">
          {/* Input box for email */}
          <label className="block text-xs font-semibold text-[#1b2a4a]">
            Email
            </label>
          <input
            type="email"
            className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] placeholder:text-[#1b2a4a]"
            placeholder="name@email.com"
          />
        </div>    

{/* Submit button for sign in */}
        <button
          type="submit"
          className="w-full bg-red-600 text-white font-bold py-2 px-4 rounded-md hover:bg-red-500 transition-colors duration-300"
        >
          Sign In
        </button>

{/*Subtext for sign in button*/}
<p className="text-[#1b2a4a] text-sm font-medium leading-normal">
          By signing in, you agree Dr.No's may use your email to send and receive updates pertaining to order and account information.
        </p>

{/* Button to create an account */}
<div className="pt-0 text-center">
  <Link href="/create-account">
  <button
    type="button"
    className="text-[#1b2a4a] font-semibold text-sm hover:underline focus:outline-none transition-colors"
  >
    Create an account
  </button>
  </Link>
</div>

{/* Button to continue as a guest */}
<div className="pt-0 text-center">
  <button 
    type="button"
    className="text-[#1b2a4a] font-semibold text-sm hover:underline focus:outline-none transition-colors"
  >
    Continue as guest
  </button>
</div>
      </main>
    </div>
  );
}