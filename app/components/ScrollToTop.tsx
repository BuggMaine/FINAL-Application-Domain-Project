'use client';

export default function ScrollToTop() {
  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Scroll back to top"
      title="Back to Top"
      className="fixed bottom-5 left-4 z-30 bg-[#1b2a4a] hover:bg-[#283e6d] text-white font-semibold py-2.5 px-3.5 rounded-full text-xs transition-all shadow-md hover:shadow-lg cursor-pointer active:scale-95"
    >
      ↑ Top
    </button>
  );
}