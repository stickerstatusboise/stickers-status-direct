"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <div className="wrap band"><h1>That didn&apos;t load</h1><p className="mt-4 text-lg">Something broke on our side. Trying again often fixes it.</p><button onClick={reset} className="btn btn-volt mt-6">Try again</button></div>; }
