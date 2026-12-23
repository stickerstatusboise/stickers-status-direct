"use client";
export default function AdminError({ reset }: { reset: () => void }) { return <div><h1 className="!text-4xl">This page didn&apos;t load</h1><p className="mt-4">Nothing was changed. Try again, and check the server log if it keeps happening.</p><button className="btn btn-volt mt-6" onClick={reset}>Try again</button></div>; }
