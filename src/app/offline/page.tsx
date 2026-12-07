// Shown when a user opens a page that was never cached while
// offline. Static EN + BN text on purpose: this page must render
// without the network, the dictionary, or any data fetch.
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="text-sm text-muted-foreground">
        Flexpharma needs the internet to load this page. Pages you already
        opened on this device may still work — the rest will load when
        you&apos;re back online.
      </p>
      <p className="text-sm text-muted-foreground">
        আপনি অফলাইনে আছেন — এই পাতাটি লোড করতে ইন্টারনেট লাগবে। আগে খোলা
        পাতাগুলো হয়তো চলবে, বাকিগুলো অনলাইনে ফিরলে লোড হবে।
      </p>
    </main>
  );
}
