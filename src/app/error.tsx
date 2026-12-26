"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FDFBF7] px-6 text-center text-[#181512]">
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#B43628]">
        Something went wrong
      </p>
      <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.02em]">
        Kagaz2Action hit a page error
      </h1>
      <p className="mt-2 max-w-[460px] text-[15px] text-[#575046]">
        {error.message || "Please reload or try again."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-[2px] bg-[#181512] px-5 py-2.5 text-[13px] font-semibold text-[#FDFBF7] cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}
